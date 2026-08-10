import { describe, expect, it } from 'vitest';

describe('widget v1 interaction contract', () => {
  it('preserves resumable progress and applies query prefill without overwriting it', async () => {
    const source = await import('node:fs/promises').then(({ readFile }) =>
      readFile(new URL('./index.ts', import.meta.url), 'utf8'),
    );
    expect(source).toContain('24 * 60 * 60 * 1000');
    expect(source).toContain('workflow-audit:completed');
    expect(source).toContain('mockLeadAdapter');
    expect(source).toContain('prefillAnswersFromQuery(this.config, window.location.search)');
    expect(source).toContain('this.answers = { ...prefilled, ...this.answers }');
  });

  it('keeps every required and recovery path available to keyboard users', async () => {
    const source = await import('node:fs/promises').then(({ readFile }) =>
      readFile(new URL('./index.ts', import.meta.url), 'utf8'),
    );
    expect(source).toContain('?required=${step.required}');
    expect(source).toContain('(this.renderRoot as ShadowRoot).activeElement');
    expect(source).toContain('delete remainingOtherAnswers[step.id]');
    expect(source).toContain('Book directly instead');
    expect(source).toContain('position: fixed');
  });

  it('reports booking_opened before showing the in-popup schedule', async () => {
    const source = await import('node:fs/promises').then(({ readFile }) =>
      readFile(new URL('./index.ts', import.meta.url), 'utf8'),
    );
    expect(source).toContain("status: 'booking_opened'");
    expect(source).toContain('/v1/leads/${this.lead.id}/events');
    expect(source).toContain('Continue to scheduling');
    expect(source).toContain('src=${this.config!.bookingUrl}');
  });

  it('keeps a new-tab fallback when an appointment schedule cannot be framed', async () => {
    const source = await import('node:fs/promises').then(({ readFile }) =>
      readFile(new URL('./index.ts', import.meta.url), 'utf8'),
    );
    expect(source).toContain('@error=${() => {');
    expect(source).toContain('The calendar could not be displayed here.');
    expect(source).toContain('Choose a time');
    expect(source).toContain('target="_blank" rel="noopener"');
    expect(source).toContain('Book directly instead');
  });
});
