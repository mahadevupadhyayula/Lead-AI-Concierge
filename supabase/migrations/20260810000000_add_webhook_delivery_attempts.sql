-- Delivery metadata is deliberately payload-free: external destinations, secrets,
-- headers, response bodies, and lead fields must not be retained in this log.
create table concierge_private.lead_webhook_attempts (
  id bigint generated always as identity primary key,
  lead_id uuid not null references concierge_private.leads(id) on delete cascade,
  outcome text not null check (outcome in ('delivered', 'failed', 'skipped')),
  failure_code text check (failure_code is null or failure_code in (
    'webhook_not_configured', 'webhook_invalid_url', 'webhook_http_error',
    'webhook_timeout', 'webhook_network_error', 'webhook_attempt_record_failed'
  )),
  response_status integer check (response_status between 100 and 599),
  created_at timestamptz not null default now(),
  check ((outcome = 'delivered' and failure_code is null) or (outcome != 'delivered' and failure_code is not null))
);

create index lead_webhook_attempts_lead_id_idx on concierge_private.lead_webhook_attempts(lead_id, created_at);
alter table concierge_private.lead_webhook_attempts enable row level security;
revoke all on concierge_private.lead_webhook_attempts from public, anon, authenticated;
