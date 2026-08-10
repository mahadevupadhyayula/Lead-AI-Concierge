# Operations

## Environment

Configure these only in Supabase Edge Function secrets:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `ALLOWED_ORIGINS` — exact comma-separated production and development origins
- `LEAD_TOKEN_SECRET` — a long random server-only value used to HMAC-sign lead tokens
- `LEAD_WEBHOOK_URL` — HTTPS receiver URL for the optional generic lead delivery adapter
- `LEAD_WEBHOOK_SIGNING_SECRET` — long random server-only value used to HMAC-sign webhook requests

No Supabase Auth is used. The browser has no direct database access; all private tables live in the `concierge_private` schema, have RLS enabled, and have no `anon`/`authenticated` grants or policies. The server-side Edge Function is the sole caller with the service role.

## Local workflow

Run `supabase start`, apply migrations with `supabase db reset`, then serve with `supabase functions serve concierge --env-file .env.local`. Never commit `.env.local`.

## Retention and deletion

Before production, implement an operator-only deletion process keyed by lead ID or email and schedule retention: 180 days for unbooked leads, 365 days for booked leads (or a stricter approved policy). Restrict Supabase dashboard access and redact email/custom text from logs.

## Current v1 boundary

## Webhook delivery

The Edge Function stores the lead before its one best-effort delivery attempt. Configure `LEAD_WEBHOOK_URL` and `LEAD_WEBHOOK_SIGNING_SECRET` as Supabase Edge Function secrets (Dashboard: Edge Functions → Secrets, or `supabase secrets set`); do not add either to widget settings, client-side code, `.env.local`, or source control. Use an HTTPS URL. Leaving either value unset safely skips delivery.

The adapter sends JSON containing the lead ID, contact, structured and “other” answers, generated summary, attribution, consent version/timestamp, funnel version, booking status, and creation time. It signs the exact body using `X-Lead-Webhook-Signature: sha256=<hex HMAC-SHA-256>` over `X-Lead-Webhook-Timestamp + "." + body`; receivers should reject stale timestamps and verify the signature in constant time. It never stores or logs the endpoint, secret, request payload, or response body. Private `lead_webhook_attempts` records only outcome, safe failure code, and HTTP status. Delivery errors never prevent lead creation or scheduling.

## Current v1 boundary

This scaffold deliberately has no model calls, CRM-specific adapters, Auth, CAPTCHA, or deployment configuration. It uses fixed-window per-IP and per-session v1 rate limits plus HMAC-signed lead tokens. Before production, rotate signing secrets, set the exact origin allowlist, configure and test the receiver, and retain the plain booking link during outages.

## Google Appointment Schedule handoff

The widget uses only the configured public Appointment Schedule URL. It does not use Google OAuth, the Google Calendar API, the Google Meet API, or Google secrets. `booking_opened` means the visitor continued from the lead summary into scheduling; it is not proof of a booked appointment. Treat the calendar's normal appointment notification workflow as the operational confirmation of a booking, and use that notification to update any CRM or follow-up process.
