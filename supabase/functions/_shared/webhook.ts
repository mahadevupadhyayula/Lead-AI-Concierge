export type LeadWebhookPayload = {
  id: string;
  contact: { name: string; email: string; company: string };
  answers: Record<string, unknown>;
  otherAnswers: Record<string, unknown>;
  summary: string;
  attribution: Record<string, unknown>;
  consent: { version: string; acceptedAt: string };
  funnelVersion: string;
  bookingStatus: string;
  createdAt: string;
};

export type WebhookResult =
  | { status: 'delivered'; responseStatus: number }
  | { status: 'failed'; failureCode: string; responseStatus?: number }
  | { status: 'skipped'; failureCode: 'webhook_not_configured' };

const encoder = new TextEncoder();
const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

/** HMAC is calculated over the exact timestamp and JSON bytes sent to the receiver. */
export async function signWebhookPayload(
  timestamp: string,
  body: string,
  secret: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, encoder.encode(`${timestamp}.${body}`)),
  );
  return `sha256=${toHex(signature)}`;
}

export async function deliverLeadWebhook(
  payload: LeadWebhookPayload,
  settings: { url?: string; secret?: string },
  fetcher: typeof fetch = fetch,
): Promise<WebhookResult> {
  if (!settings.url || !settings.secret)
    return { status: 'skipped', failureCode: 'webhook_not_configured' };
  let url: URL;
  try {
    url = new URL(settings.url);
  } catch {
    return { status: 'failed', failureCode: 'webhook_invalid_url' };
  }
  if (url.protocol !== 'https:') return { status: 'failed', failureCode: 'webhook_invalid_url' };

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const body = JSON.stringify(payload);
  try {
    const delivery = await fetcher(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-lead-webhook-id': payload.id,
        'x-lead-webhook-timestamp': timestamp,
        'x-lead-webhook-signature': await signWebhookPayload(timestamp, body, settings.secret),
      },
      body,
      signal: AbortSignal.timeout(5_000),
    });
    return delivery.ok
      ? { status: 'delivered', responseStatus: delivery.status }
      : { status: 'failed', failureCode: 'webhook_http_error', responseStatus: delivery.status };
  } catch (error) {
    return {
      status: 'failed',
      failureCode:
        error instanceof DOMException && error.name === 'TimeoutError'
          ? 'webhook_timeout'
          : 'webhook_network_error',
    };
  }
}
