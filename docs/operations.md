# Operations

## Environment

Configure these only in Supabase Edge Function secrets:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `ALLOWED_ORIGINS` — exact comma-separated production and development origins
- `LEAD_TOKEN_SECRET` — a long random server-only value used to HMAC-sign lead tokens

No Supabase Auth is used. The browser has no direct database access; all four tables live in the `concierge_private` schema, have RLS enabled, and have no `anon`/`authenticated` grants or policies. The server-side Edge Function is the sole caller with the service role.

## Local workflow

Run `supabase start`, apply migrations with `supabase db reset`, then serve with `supabase functions serve concierge --env-file .env.local`. Never commit `.env.local`.

## Retention and deletion

Before production, implement an operator-only deletion process keyed by lead ID or email and schedule retention: 180 days for unbooked leads, 365 days for booked leads (or a stricter approved policy). Restrict Supabase dashboard access and redact email/custom text from logs.

## Current v1 boundary

This scaffold deliberately has no model calls, external webhooks, CRM adapters, Auth, CAPTCHA, or deployment configuration. It uses fixed-window per-IP and per-session v1 rate limits plus HMAC-signed lead tokens. Before production, rotate the signing secret, set the exact origin allowlist, and retain the plain booking link during outages.
