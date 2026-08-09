import { describe, expect, it } from 'vitest';

describe('widget persistence contract', () => {
  it('uses a 24-hour session expiry', async () => {
    const source = await import('node:fs/promises').then(({ readFile }) => readFile(new URL('./index.ts', import.meta.url), 'utf8'));
    expect(source).toContain('24 * 60 * 60 * 1000');
    expect(source).toContain('workflow-audit:completed');
    expect(source).toContain('mockLeadAdapter');
  });
});
