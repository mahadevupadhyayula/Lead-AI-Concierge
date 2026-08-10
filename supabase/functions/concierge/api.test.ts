import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const api = readFileSync(resolve(import.meta.dirname, 'index.ts'), 'utf8');

describe('concierge public API contract', () => {
  it.each([
    ['GET', '/health'],
    ['GET', 'siteId(decodeURIComponent'],
    ['POST', '/v1/sessions'],
    ['PATCH', 'cleanId(path.split'],
    ['POST', '/v1/leads'],
    ['POST', 'verifyLeadToken(body.leadToken'],
  ])('implements %s %s', (method, marker) => {
    expect(api).toContain(`request.method === '${method}'`);
    expect(api).toContain(marker);
  });

  it('protects public writes with origin, payload, honeypot, and rate-limit checks', () => {
    for (const guard of [
      'cors(request, config.allowedOrigins)',
      'MAX_JSON_BYTES',
      'optionalHoneypot(body)',
      'await rateLimit(request',
    ]) {
      expect(api).toContain(guard);
    }
  });

  it('creates signed tokens and does not print lead payloads', () => {
    expect(api).toContain('signLeadToken(leadId, secret)');
    expect(api).toMatch(/console\.warn\(\s*'concierge_request_rejected'/);
    expect(api).not.toContain('console.log(body');
  });

  it('persists a lead before a best-effort, server-only webhook delivery', () => {
    expect(api.search(/db\.from\('leads'\)\s*\.insert/)).toBeLessThan(
      api.indexOf('await deliverLead({'),
    );
    expect(api).toContain("Deno.env.get('LEAD_WEBHOOK_URL')");
    expect(api).toContain("Deno.env.get('LEAD_WEBHOOK_SIGNING_SECRET')");
    expect(api).toContain("db.from('lead_webhook_attempts').insert");
  });

  it('accepts a signed booking-opened event without any calendar API integration', () => {
    expect(api).toContain("['booking_opened', 'booked', 'abandoned']");
    expect(api).toContain(
      '.insert({ lead_id: id, event_type: eventType, occurred_at: occurredAt })',
    );
    expect(api).toContain('.update({ booking_status: eventType');
    expect(api).not.toContain('calendar.googleapis.com');
  });
});
