import { describe, expect, it, vi } from 'vitest';
import { deliverLeadWebhook, signWebhookPayload, type LeadWebhookPayload } from './webhook.ts';

const payload: LeadWebhookPayload = {
  id: '11111111-1111-4111-8111-111111111111',
  contact: { name: 'Ada', email: 'ada@example.com', company: 'Analytical Engines' },
  answers: { challenge: 'automation' },
  otherAnswers: {},
  summary: 'Ada needs automation.',
  attribution: { source: 'newsletter' },
  consent: { version: '2026-08', acceptedAt: '2026-08-10T00:00:00.000Z' },
  funnelVersion: 'v1',
  bookingStatus: 'started',
  createdAt: '2026-08-10T00:00:00.000Z',
};

describe('lead webhook delivery', () => {
  it('delivers the complete lead with an HMAC signature', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    await expect(
      deliverLeadWebhook(
        payload,
        { url: 'https://receiver.example/leads', secret: 'signing-secret' },
        fetcher,
      ),
    ).resolves.toEqual({ status: 'delivered', responseStatus: 202 });
    const [url, init] = fetcher.mock.calls[0] as [URL, RequestInit];
    expect(url.href).toBe('https://receiver.example/leads');
    expect(init.body).toBe(JSON.stringify(payload));
    const headers = init.headers as Record<string, string>;
    expect(headers['x-lead-webhook-signature']).toBe(
      await signWebhookPayload(
        headers['x-lead-webhook-timestamp'],
        init.body as string,
        'signing-secret',
      ),
    );
  });

  it('returns redacted failure metadata and never reads a response body', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response('sensitive receiver detail', { status: 500 }));
    await expect(
      deliverLeadWebhook(
        payload,
        { url: 'https://receiver.example/leads', secret: 'signing-secret' },
        fetcher,
      ),
    ).resolves.toEqual({
      status: 'failed',
      failureCode: 'webhook_http_error',
      responseStatus: 500,
    });
    await expect(
      deliverLeadWebhook(
        payload,
        { url: 'https://receiver.example/leads', secret: 'signing-secret' },
        vi.fn().mockRejectedValue(new Error('connection refused')),
      ),
    ).resolves.toEqual({ status: 'failed', failureCode: 'webhook_network_error' });
  });

  it('generates a stable SHA-256 signature for the exact signed bytes', async () => {
    await expect(signWebhookPayload('1700000000', '{"id":"lead-1"}', 'test-secret')).resolves.toBe(
      'sha256=ed8a40a2674c8f127d37c2735da0e93930f979ae6f2bcf5217ac795784549d8e',
    );
  });
});
