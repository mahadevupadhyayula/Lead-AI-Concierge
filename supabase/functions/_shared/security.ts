const encoder = new TextEncoder();
const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
const unbase64url = (input: string) =>
  Uint8Array.from(atob(input.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

export async function signLeadToken(leadId: string, secret: string): Promise<string> {
  const header = base64url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payload = base64url(
    encoder.encode(
      JSON.stringify({ sub: leadId, typ: 'lead', iat: Math.floor(Date.now() / 1000) }),
    ),
  );
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, encoder.encode(`${header}.${payload}`)),
  );
  return `${header}.${payload}.${base64url(signature)}`;
}

export async function verifyLeadToken(
  token: unknown,
  leadId: string,
  secret: string,
): Promise<boolean> {
  if (typeof token !== 'string') return false;
  const [header, payload, signature, extra] = token.split('.');
  if (!header || !payload || !signature || extra) return false;
  const expected = await signLeadTokenForPayload(header, payload, secret);
  if (expected.length !== signature.length) return false;
  let different = 0;
  for (let i = 0; i < expected.length; i++)
    different |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  if (different !== 0) return false;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(unbase64url(payload)));
    return parsed.sub === leadId && parsed.typ === 'lead';
  } catch {
    return false;
  }
}

async function signLeadTokenForPayload(
  header: string,
  payload: string,
  secret: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return base64url(
    new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`${header}.${payload}`))),
  );
}

export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Array.from(new Uint8Array(digest), (item) => item.toString(16).padStart(2, '0')).join('');
}

export function clientIp(request: Request): string {
  // Supabase's edge proxy supplies this header; never use a client-provided body field.
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

export function redactForLog(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(redactForLog);
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) =>
      /email|other|text|name|company/i.test(key) ? [key, '[redacted]'] : [key, redactForLog(item)],
    ),
  );
}
