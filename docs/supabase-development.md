# Supabase development and deployment

This repository is ready for local Supabase development but is intentionally not linked to a cloud project. The `project_id` in `supabase/config.toml` is a local CLI identifier, not a production project reference.

## Local development

Prerequisites: Docker, Node.js 22+, npm 10+, and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

1. Install Node dependencies: `npm ci`.
2. Start local Supabase: `supabase start`.
3. Copy `.env.example` to `.env.local` and replace only the two local Supabase values with the values shown by `supabase status`. Generate any local `LEAD_TOKEN_SECRET`; leave the optional webhook variables blank unless testing a receiver.
4. Rebuild the database from migrations: `npm run db:reset`.
5. Serve the function: `npm run functions:serve`.
6. In another terminal, run the widget demo: `npm run demo -w @lead-ai-concierge/widget`.

The local function URL is normally `http://127.0.0.1:54321/functions/v1/concierge`. It uses `verify_jwt = false` because the public API has its own validation, rate limiting, and signed lead-token controls; it does not expose the database to browser roles.

## Migration workflow

Migrations are append-only files in `supabase/migrations`, named `YYYYMMDDHHMMSS_description.sql`.

1. Create a migration with `supabase migration new meaningful_change`.
2. Edit the new SQL file; do not modify an already-applied production migration.
3. Validate from a clean local database: `supabase db reset`.
4. Run `npm run lint`, `npm test`, and `npm run typecheck`.
5. Commit the migration with its tests. CI validates the repository but never contacts Supabase.

For production, review the generated migration and take a database backup through your approved process before `supabase db push`.

## Edge Function secrets

Use `.env.example` for local names and `.env.production.example` as a production checklist. Neither file contains working credentials. Set these as Supabase Edge Function secrets, never in widget code, GitHub Pages, GitHub Actions variables, or source control:

| Secret                        | Purpose                                                   |
| ----------------------------- | --------------------------------------------------------- |
| `SUPABASE_URL`                | Supabase project URL for the server-side client.          |
| `SUPABASE_SERVICE_ROLE_KEY`   | Server-only database access; never expose to a browser.   |
| `LEAD_TOKEN_SECRET`           | HMAC secret for the lead event token.                     |
| `LEAD_WEBHOOK_URL`            | Optional HTTPS receiver; leave unset to disable delivery. |
| `LEAD_WEBHOOK_SIGNING_SECRET` | HMAC secret for webhook delivery.                         |
| `ALLOWED_ORIGINS`             | Exact, comma-separated browser origins.                   |

Generate the two signing values with a password manager or `openssl rand -base64 48`. Store them in your approved secrets manager, rotate them under change control, and use a different value per environment.

## CORS allowlists

`ALLOWED_ORIGINS` takes precedence over the checked-in public funnel configuration. Entries must be exact origins: scheme, hostname, and optional port; no path, wildcard, or trailing slash. The function rejects a request with an unlisted `Origin` and returns `Vary: Origin`.

Use this shape in production, substituting your real domains:

```
ALLOWED_ORIGINS=https://www.example.com,https://YOUR_GITHUB_USER.github.io,http://localhost:5173
```

- Production website: include each canonical host separately, such as `https://www.example.com` and `https://example.com` if both are served.
- GitHub Pages: include the full Pages origin, such as `https://acme.github.io` (or `https://acme.github.io/repository` is **not** valid because paths are not origins; use `https://acme.github.io`).
- Local development: include the actual dev-server origin, usually `http://localhost:5173`; add `http://127.0.0.1:5173` only when used.

## Versioned widget releases

Treat the widget version in `packages/widget/package.json` as the release version.

1. Update it using `npm version <major|minor|patch> --workspace @lead-ai-concierge/widget --no-git-tag-version` and inspect the diff.
2. Run `npm ci`, `npm run lint`, `npm test`, `npm run typecheck`, and `npm run widget:build`.
3. Upload `packages/widget/dist/widget.js` under an immutable, versioned path, for example `/assets/lead-ai-concierge/widget-0.1.1.js`.
4. Update the host page script URL to that exact version, test the host page against the production CORS allowlist, and retain the previous asset for rollback.
5. Commit the package version and release notes, then create an annotated Git tag such as `widget-v0.1.1` after approval.

The build output is deliberately ignored by Git; release it to the static host rather than committing compiled assets.

## Manual production deployment (approval required)

Run these only after you have created and selected a Supabase project, reviewed the migration, set the real secrets, and approved the release. This repository and its CI do not run any of them automatically.

```bash
# Authenticate and link only after explicit approval.
supabase login
supabase link --project-ref YOUR_PROJECT_REF

# Review cloud-impacting changes, then apply the database migration.
supabase db push

# Set real secret values from a secure terminal or approved secrets manager.
supabase secrets set --env-file .env.production

# Deploy the public Edge Function using its checked-in JWT configuration.
supabase functions deploy concierge

# Build and upload the versioned widget to your chosen static host.
npm ci
npm run widget:build
```

After deployment, call `GET https://YOUR_PROJECT_REF.supabase.co/functions/v1/concierge/health` and test one allowed browser origin plus one rejected origin. Do not use a service-role key in either browser test.
