-- Private persistence for the public concierge API.  Browser roles receive no
-- privileges or RLS policies; only the Edge Function service role accesses it.
create schema if not exists concierge_private;
revoke all on schema concierge_private from public, anon, authenticated;

create table concierge_private.concierge_sessions (
  id uuid primary key,
  site_id text not null check (char_length(site_id) between 1 and 100),
  answers jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (jsonb_typeof(answers) = 'object')
);

create table concierge_private.leads (
  id uuid primary key,
  session_id uuid not null references concierge_private.concierge_sessions(id),
  funnel_version text not null check (char_length(funnel_version) between 1 and 100),
  name text not null check (char_length(name) between 1 and 100),
  email text not null check (char_length(email) between 3 and 254),
  company text not null check (char_length(company) between 1 and 150),
  answers jsonb not null,
  other_answers jsonb not null default '{}'::jsonb,
  summary text not null check (char_length(summary) between 1 and 2000),
  attribution jsonb not null default '{}'::jsonb,
  consent_version text not null check (char_length(consent_version) between 1 and 100),
  consent_accepted_at timestamptz not null,
  booking_status text not null default 'started'
    check (booking_status in ('started', 'booking_opened', 'booked', 'abandoned')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(answers) = 'object'),
  check (jsonb_typeof(other_answers) = 'object'),
  check (jsonb_typeof(attribution) = 'object')
);

create table concierge_private.lead_events (
  id bigint generated always as identity primary key,
  lead_id uuid not null references concierge_private.leads(id) on delete cascade,
  event_type text not null check (event_type in ('booking_opened', 'booked', 'abandoned')),
  occurred_at timestamptz not null,
  created_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  check (jsonb_typeof(metadata) = 'object')
);

-- A single row is consumed atomically for each key/window.  The API uses IP
-- and session keys; request payloads are never stored here.
create table concierge_private.rate_limits (
  key text not null check (char_length(key) between 1 and 200),
  window_started_at timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (key, window_started_at)
);

create index leads_email_idx on concierge_private.leads(email);
create index leads_created_at_idx on concierge_private.leads(created_at);
create index lead_events_lead_id_idx on concierge_private.lead_events(lead_id, created_at);
create index rate_limits_updated_at_idx on concierge_private.rate_limits(updated_at);

alter table concierge_private.concierge_sessions enable row level security;
alter table concierge_private.leads enable row level security;
alter table concierge_private.lead_events enable row level security;
alter table concierge_private.rate_limits enable row level security;

create or replace function concierge_private.consume_rate_limit(
  limit_key text,
  window_seconds integer,
  max_requests integer
) returns boolean
language plpgsql
security definer
set search_path = concierge_private, pg_temp
as $$
declare
  bucket timestamptz;
  new_count integer;
begin
  if window_seconds < 1 or max_requests < 1 then raise exception 'invalid rate limit'; end if;
  bucket := to_timestamp(floor(extract(epoch from clock_timestamp()) / window_seconds) * window_seconds);
  insert into rate_limits(key, window_started_at, request_count, updated_at)
  values (limit_key, bucket, 1, now())
  on conflict (key, window_started_at) do update
    set request_count = rate_limits.request_count + 1, updated_at = now()
  returning request_count into new_count;
  return new_count <= max_requests;
end;
$$;

revoke all on all tables in schema concierge_private from public, anon, authenticated;
revoke all on function concierge_private.consume_rate_limit(text, integer, integer) from public, anon, authenticated;
