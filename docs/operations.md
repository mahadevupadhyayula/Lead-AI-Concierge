# Operations

## Environment

Configure these only in Supabase Edge Function secrets:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `ALLOWED_ORIGINS` — exact comma-separated production and development origins

No Supabase Auth is used. The browser has no direct database access; RLS is enabled on both tables and the server-side Edge Function uses the service role.

## Local workflow

Run `supabase start`, apply migrations with `supabase db reset`, then serve with `supabase functions serve concierge --env-file .env.local`. Never commit `.env.local`.

## Retention and deletion

Before production, implement an operator-only deletion process keyed by lead ID or email and schedule retention: 180 days for unbooked leads, 365 days for booked leads (or a stricter approved policy). Restrict Supabase dashboard access and redact email/custom text from logs.

## Current v1 boundary

This scaffold deliberately has no model calls, external webhooks, CRM adapters, Auth, CAPTCHA, or deployment configuration. Add rate limiting and a signed lead token verification before accepting public production traffic; retain the plain booking link during outages.
