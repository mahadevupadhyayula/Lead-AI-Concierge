# Lead AI Concierge

Config-driven, click-first discovery-call funnel: a Lit web component, shared TypeScript contracts, and a Supabase Edge Function/API backed by Supabase Postgres. It intentionally includes no AI calls, external integrations, Supabase Auth, resource provisioning, or deployment.

## Prerequisites

Node.js 22+, npm 10+, and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

## Local development

```bash
npm install
npm run build
npm run lint
npm test
npm run typecheck
supabase start
supabase db reset
supabase functions serve concierge --env-file .env.local
```

Copy `.env.example` to `.env.local`, fill it with values from local `supabase status`, and keep it uncommitted. Use `configs/workflow-audit.json` as the source of public funnel behavior. Replace its placeholder calendar URL and API host only when configuring a real environment.

## Repository map

- `packages/shared` — Zod contracts, config validation, answer validation, deterministic summary.
- `packages/widget` — Lit custom element (`<workflow-audit-concierge>`).
- `supabase/functions` — public config, anonymous sessions, validated step writes, lead creation, and health endpoint.
- `supabase/migrations` — private session/lead tables with RLS.
- `docs/` — integration and operating guidance.

See [integration](docs/integration.md) and [operations](docs/operations.md) for production prerequisites.
See the [Supabase development and deployment guide](docs/supabase-development.md) for migrations, CORS, secrets, widget releases, and the explicit approval-gated production commands.
