import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(resolve(import.meta.dirname, '20260809000000_create_concierge.sql'), 'utf8');

describe('concierge database migration', () => {
  it('keeps all browser-sensitive records in a private schema with RLS', () => {
    for (const table of ['concierge_sessions', 'leads', 'lead_events', 'rate_limits']) {
      expect(migration).toContain(`concierge_private.${table}`);
      expect(migration).toContain(`alter table concierge_private.${table} enable row level security`);
    }
    expect(migration).toContain('revoke all on all tables in schema concierge_private from public, anon, authenticated');
  });

  it('uses an atomic rate-limit function instead of browser-side counters', () => {
    expect(migration).toContain('create or replace function concierge_private.consume_rate_limit');
    expect(migration).toContain('on conflict (key, window_started_at) do update');
  });
});
