import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { cors, response } from '../_shared/cors.ts';
const service = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
);
const config = JSON.parse(await Deno.readTextFile('../../configs/workflow-audit.json'));
const json = (r: Request) => r.json().catch(() => null);
Deno.serve(async (request) => {
  const headers = cors(request);
  if (!headers) return response({ error: 'origin_not_allowed' }, 403);
  if (request.method === 'OPTIONS') return new Response(null, { headers });
  const url = new URL(request.url);
  const path = url.pathname.replace(/^.*\/concierge/, '');
  if (request.method === 'GET' && path === '/health') return response({ ok: true }, 200, headers);
  if (request.method === 'GET' && path.startsWith('/v1/config/'))
    return response(config, 200, headers);
  if (request.method === 'POST' && path === '/v1/sessions') {
    const id = crypto.randomUUID();
    await service.from('concierge_sessions').insert({
      id,
      site_id: 'default',
      expires_at: new Date(Date.now() + 86400000).toISOString(),
    });
    return response({ id, expiresAt: new Date(Date.now() + 86400000).toISOString() }, 201, headers);
  }
  if (request.method === 'PATCH' && path.startsWith('/v1/sessions/')) {
    const id = path.split('/')[3];
    const body = await json(request);
    if (!body?.stepId || body.value === undefined)
      return response({ error: 'invalid_payload' }, 400, headers);
    const step = config.steps.find((s: { id: string }) => s.id === body.stepId);
    if (!step) return response({ error: 'unknown_step' }, 400, headers);
    const allowed = step.options?.map((o: { id: string }) => o.id);
    if (
      allowed &&
      !(Array.isArray(body.value) ? body.value : [body.value]).every((v: string) =>
        allowed.includes(v),
      )
    )
      return response({ error: 'unknown_option' }, 400, headers);
    const { data } = await service
      .from('concierge_sessions')
      .select('answers')
      .eq('id', id)
      .single();
    if (!data) return response({ error: 'not_found' }, 404, headers);
    await service
      .from('concierge_sessions')
      .update({
        answers: { ...data.answers, [body.stepId]: body.value },
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);
    return response({ ok: true }, 200, headers);
  }
  if (request.method === 'POST' && path === '/v1/leads') {
    const b = await json(request);
    if (
      !b?.consent?.accepted ||
      !b?.contact?.name ||
      !/^\S+@\S+\.\S+$/.test(b?.contact?.email ?? '')
    )
      return response({ error: 'invalid_lead' }, 400, headers);
    const summary = `${b.contact.name} at ${b.contact.company} is looking to help ${b.answers?.owning_team ?? 'their team'} with ${b.answers?.challenge ?? 'a workflow challenge'}.`;
    const id = crypto.randomUUID();
    await service.from('concierge_leads').insert({
      id,
      session_id: b.sessionId,
      funnel_version: b.funnelVersion,
      name: b.contact.name,
      email: b.contact.email,
      company: b.contact.company,
      answers: b.answers ?? {},
      other_answers: b.otherAnswers ?? {},
      summary,
      attribution: b.attribution ?? {},
      consent_version: b.consent.version,
      consent_accepted_at: new Date().toISOString(),
      booking_status: 'started',
    });
    return response({ id, summary, leadToken: crypto.randomUUID() }, 201, headers);
  }
  if (request.method === 'POST' && /^\/v1\/leads\/[^/]+\/events$/.test(path)) {
    const id = path.split('/')[3];
    const body = await json(request);
    if (!['booking_opened', 'booked', 'abandoned'].includes(body?.status)) {
      return response({ error: 'invalid_event' }, 400, headers);
    }
    const { error } = await service
      .from('concierge_leads')
      .update({ booking_status: body.status, updated_at: new Date().toISOString() })
      .eq('id', id);
    return error
      ? response({ error: 'not_found' }, 404, headers)
      : response({ ok: true }, 200, headers);
  }
  return response({ error: 'not_found' }, 404, headers);
});
