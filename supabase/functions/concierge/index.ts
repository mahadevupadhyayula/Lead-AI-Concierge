import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { cors, response } from '../_shared/cors.ts';
import {
  contact,
  MAX_JSON_BYTES,
  object,
  optionalHoneypot,
  plainObject,
  siteId,
  uuid,
} from '../_shared/schemas.ts';
import {
  clientIp,
  redactForLog,
  sha256,
  signLeadToken,
  verifyLeadToken,
} from '../_shared/security.ts';
import { deliverLeadWebhook, type LeadWebhookPayload } from '../_shared/webhook.ts';

type Step = {
  id: string;
  type: string;
  required: boolean;
  options?: { id: string; label: string; allowsOther?: boolean }[];
};
type Config = {
  version: string;
  consentVersion: string;
  allowedOrigins: string[];
  steps: Step[];
} & Record<string, unknown>;
const config = JSON.parse(
  await Deno.readTextFile(new URL('../../../configs/workflow-audit.json', import.meta.url)),
) as Config;
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  db: { schema: 'concierge_private' },
});
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

const json = async (request: Request): Promise<Record<string, unknown>> => {
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > MAX_JSON_BYTES) throw new Error('payload_too_large');
  const text = await request.text();
  if (text.length > MAX_JSON_BYTES) throw new Error('payload_too_large');
  return object(JSON.parse(text));
};
const cleanId = (value: string, field = 'id') => uuid(value, field);
const pathAfterFunction = (pathname: string) => pathname.replace(/^.*\/concierge(?=\/|$)/, '');

function validateAnswers(answersValue: unknown, otherValue: unknown, requireComplete = true) {
  const answers = plainObject(answersValue, 'answers', config.steps.length);
  const otherAnswers = plainObject(otherValue ?? {}, 'other_answers', config.steps.length);
  for (const key of Object.keys(answers)) {
    const step = config.steps.find((item) => item.id === key);
    if (!step) throw new Error('unknown_step');
    const values = Array.isArray(answers[key]) ? answers[key] : [answers[key]];
    if (
      !values.length ||
      values.length > 20 ||
      values.some((item) => typeof item !== 'string' || item.length > 200)
    )
      throw new Error('invalid_answer');
    if (step.options && values.some((item) => !step.options!.some((option) => option.id === item)))
      throw new Error('unknown_option');
    if (
      !step.options &&
      (values.length !== 1 || typeof values[0] !== 'string' || values[0].trim().length > 500)
    )
      throw new Error('invalid_answer');
  }
  for (const step of config.steps) {
    const raw = answers[step.id];
    if (requireComplete && step.required && raw === undefined)
      throw new Error('required_answer_missing');
    if (!step.options || raw === undefined) continue;
    const values = Array.isArray(raw) ? raw : [raw];
    const needsOther = values.some(
      (value) => step.options!.find((option) => option.id === value)?.allowsOther,
    );
    const other = otherAnswers[step.id];
    if (needsOther && (typeof other !== 'string' || !other.trim() || other.length > 500))
      throw new Error('other_answer_required');
    if (!needsOther && other !== undefined) throw new Error('unexpected_other_answer');
  }
  if (Object.keys(otherAnswers).some((key) => !config.steps.some((step) => step.id === key)))
    throw new Error('unknown_other_answer');
  return { answers, otherAnswers };
}

function summary(
  answers: Record<string, unknown>,
  other: Record<string, unknown>,
  details: { name: string; company: string },
) {
  const label = (id: string) => {
    const step = config.steps.find((item) => item.id === id);
    const value = answers[id];
    if (!step || value === undefined) return undefined;
    return (Array.isArray(value) ? value : [value])
      .map((item) => {
        const option = step.options?.find((candidate) => candidate.id === item);
        return option?.allowsOther ? other[id] : (option?.label ?? item);
      })
      .join(', ');
  };
  return `${details.name} at ${details.company} is looking to help ${label('owning_team') ?? 'their team'} with ${label('challenge') ?? 'a workflow challenge'}. The workflow involves ${label('input_types') ?? 'unspecified inputs'} and should result in ${label('desired_outcome') ?? 'a clearer outcome'}.${label('approval_requirement') ? ` Approval requirement: ${label('approval_requirement')}.` : ''}`;
}

async function rateLimit(request: Request, sessionId?: string) {
  const ipKey = `ip:${await sha256(clientIp(request))}`;
  const keys = [[ipKey, 60, 30], ...(sessionId ? [[`session:${sessionId}`, 60, 60]] : [])] as [
    string,
    number,
    number,
  ][];
  for (const [key, seconds, max] of keys) {
    const { data, error } = await db.rpc('consume_rate_limit', {
      limit_key: key,
      window_seconds: seconds,
      max_requests: max,
    });
    if (error) throw new Error('rate_limit_unavailable');
    if (!data) throw new Error('rate_limited');
  }
}

async function deliverLead(lead: LeadWebhookPayload) {
  // These values are Edge Function secrets only. They are never included in a response.
  const result = await deliverLeadWebhook(lead, {
    url: Deno.env.get('LEAD_WEBHOOK_URL'),
    secret: Deno.env.get('LEAD_WEBHOOK_SIGNING_SECRET'),
  });
  const { error } = await db.from('lead_webhook_attempts').insert({
    lead_id: lead.id,
    outcome: result.status,
    failure_code: 'failureCode' in result ? result.failureCode : null,
    response_status: 'responseStatus' in result ? result.responseStatus : null,
  });
  if (error)
    console.warn('lead_webhook_attempt_record_failed', { leadId: lead.id, outcome: result.status });
  if (result.status === 'failed')
    console.warn('lead_webhook_delivery_failed', {
      leadId: lead.id,
      failureCode: result.failureCode,
      responseStatus: result.responseStatus,
    });
}

Deno.serve(async (request) => {
  const headers = cors(request, config.allowedOrigins);
  if (!headers) return response({ error: 'origin_not_allowed' }, 403);
  if (request.method === 'OPTIONS') return new Response(null, { headers });
  const path = pathAfterFunction(new URL(request.url).pathname);
  try {
    if (request.method === 'GET' && path === '/health') return response({ ok: true }, 200, headers);
    if (request.method === 'GET' && /^\/v1\/config\/[^/]+$/.test(path)) {
      siteId(decodeURIComponent(path.split('/')[3]));
      return response(config, 200, headers);
    }
    if (request.method === 'POST' && path === '/v1/sessions') {
      const body = await json(request);
      optionalHoneypot(body);
      const requestedSite = siteId(typeof body.siteId === 'string' ? body.siteId : 'default');
      await rateLimit(request);
      const id = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
      const { error } = await db
        .from('concierge_sessions')
        .insert({ id, site_id: requestedSite, expires_at: expiresAt });
      if (error) throw new Error('session_create_failed');
      return response({ id, expiresAt }, 201, headers);
    }
    if (request.method === 'PATCH' && /^\/v1\/sessions\/[^/]+$/.test(path)) {
      const id = cleanId(path.split('/')[3], 'session_id');
      const body = await json(request);
      optionalHoneypot(body);
      await rateLimit(request, id);
      const stepId = typeof body.stepId === 'string' ? body.stepId : '';
      const step = config.steps.find((item) => item.id === stepId);
      if (!step || body.value === undefined)
        throw new Error(step ? 'invalid_answer' : 'unknown_step');
      const { data: session } = await db
        .from('concierge_sessions')
        .select('answers, expires_at')
        .eq('id', id)
        .maybeSingle();
      if (!session || new Date(session.expires_at).getTime() <= Date.now())
        return response({ error: 'not_found' }, 404, headers);
      const checked = validateAnswers(
        { ...session.answers, [stepId]: body.value },
        body.otherAnswers ?? {},
        false,
      );
      const { error } = await db
        .from('concierge_sessions')
        .update({ answers: checked.answers, updated_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw new Error('session_update_failed');
      return response({ ok: true }, 200, headers);
    }
    if (request.method === 'POST' && path === '/v1/leads') {
      const body = await json(request);
      optionalHoneypot(body);
      const sessionId = cleanId(String(body.sessionId ?? ''), 'session_id');
      await rateLimit(request, sessionId);
      const details = contact(body.contact);
      const consent = object(body.consent, 'consent');
      if (
        consent.accepted !== true ||
        typeof consent.version !== 'string' ||
        consent.version !== config.consentVersion
      )
        throw new Error('invalid_consent');
      const secret = Deno.env.get('LEAD_TOKEN_SECRET');
      if (!secret) throw new Error('lead_token_unavailable');
      const { data: session } = await db
        .from('concierge_sessions')
        .select('id, site_id, expires_at')
        .eq('id', sessionId)
        .maybeSingle();
      if (!session || new Date(session.expires_at).getTime() <= Date.now())
        return response({ error: 'invalid_session' }, 400, headers);
      const checked = validateAnswers(body.answers, body.otherAnswers);
      const leadId = crypto.randomUUID();
      const leadSummary = summary(checked.answers, checked.otherAnswers, details);
      const attribution = plainObject(body.attribution ?? {}, 'attribution', 10);
      const consentAcceptedAt = new Date().toISOString();
      const funnelVersion =
        typeof body.funnelVersion === 'string' ? body.funnelVersion.slice(0, 100) : config.version;
      const { error } = await db.from('leads').insert({
        id: leadId,
        session_id: sessionId,
        funnel_version: funnelVersion,
        name: details.name,
        email: details.email,
        company: details.company,
        answers: checked.answers,
        other_answers: checked.otherAnswers,
        summary: leadSummary,
        attribution,
        consent_version: consent.version,
        consent_accepted_at: consentAcceptedAt,
      });
      if (error) throw new Error('lead_create_failed');
      // Delivery is best-effort: a receiver outage must not block the booking journey.
      await deliverLead({
        id: leadId,
        contact: details,
        answers: checked.answers,
        otherAnswers: checked.otherAnswers,
        summary: leadSummary,
        attribution,
        consent: { version: consent.version, acceptedAt: consentAcceptedAt },
        funnelVersion,
        bookingStatus: 'started',
        createdAt: consentAcceptedAt,
      });
      return response(
        { id: leadId, summary: leadSummary, leadToken: await signLeadToken(leadId, secret) },
        201,
        headers,
      );
    }
    if (request.method === 'POST' && /^\/v1\/leads\/[^/]+\/events$/.test(path)) {
      const id = cleanId(path.split('/')[3], 'lead_id');
      const body = await json(request);
      optionalHoneypot(body);
      await rateLimit(request);
      const secret = Deno.env.get('LEAD_TOKEN_SECRET');
      if (!secret || !(await verifyLeadToken(body.leadToken, id, secret)))
        return response({ error: 'invalid_lead_token' }, 401, headers);
      const eventType = body.status;
      if (!['booking_opened', 'booked', 'abandoned'].includes(String(eventType)))
        throw new Error('invalid_event');
      const occurredAt =
        typeof body.occurredAt === 'string' && !Number.isNaN(Date.parse(body.occurredAt))
          ? body.occurredAt
          : new Date().toISOString();
      const { data: lead } = await db.from('leads').select('id').eq('id', id).maybeSingle();
      if (!lead) return response({ error: 'not_found' }, 404, headers);
      const { error } = await db
        .from('lead_events')
        .insert({ lead_id: id, event_type: eventType, occurred_at: occurredAt });
      if (error) throw new Error('event_create_failed');
      await db
        .from('leads')
        .update({ booking_status: eventType, updated_at: new Date().toISOString() })
        .eq('id', id);
      return response({ ok: true }, 201, headers);
    }
    return response({ error: 'not_found' }, 404, headers);
  } catch (error) {
    // Never log request bodies: they can include email and free-text answers.
    console.warn(
      'concierge_request_rejected',
      redactForLog({ error: error instanceof Error ? error.message : 'unknown', path }),
    );
    const message = error instanceof Error ? error.message : 'invalid_payload';
    return response(
      { error: message },
      message === 'payload_too_large'
        ? 413
        : message === 'rate_limited'
          ? 429
          : message.includes('unavailable')
            ? 503
            : 400,
      headers,
    );
  }
});
