export function cors(request: Request, configOrigins: string[] = []) {
  const origin = request.headers.get('origin') ?? '';
  const fromEnv = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  const allowed = fromEnv.length ? fromEnv : configOrigins;
  if (origin && !allowed.includes(origin)) return null;
  return {
    'Access-Control-Allow-Origin': origin || allowed[0] || '',
    'Access-Control-Allow-Headers': 'authorization, content-type, x-session-token',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    Vary: 'Origin',
  };
}
export function response(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}
