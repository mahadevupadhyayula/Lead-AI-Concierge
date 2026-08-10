import { describe, expect, it } from 'vitest';
import { businessEmail, contact, optionalHoneypot, plainObject, uuid } from './schemas.ts';
import { signLeadToken, verifyLeadToken } from './security.ts';

describe('Edge Function input schemas', () => {
  it('requires a business email and complete contact details', () => {
    expect(() => businessEmail('person@gmail.com')).toThrow('invalid_business_email');
    expect(() => contact({ name: 'Ada', email: 'ada@acme.test', company: 'Acme' })).not.toThrow();
    expect(() => contact({ name: 'Ada', email: 'ada@acme.test', company: '' })).toThrow(
      'invalid_company',
    );
  });

  it('rejects bot honeypot and oversized object shapes', () => {
    expect(() => optionalHoneypot({ website: 'https://spam.test' })).toThrow('bot_detected');
    expect(() =>
      plainObject(
        Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`k${i}`, i])),
        'answers',
      ),
    ).toThrow('invalid_answers');
  });

  it('only accepts UUID route identifiers', () => {
    expect(() => uuid('nope', 'lead_id')).toThrow('invalid_lead_id');
    expect(uuid('550e8400-e29b-41d4-a716-446655440000')).toContain('550e8400');
  });

  it('signs lead tokens that cannot be replayed for another lead', async () => {
    const id = '550e8400-e29b-41d4-a716-446655440000';
    const token = await signLeadToken(id, 'test-only-secret');
    await expect(verifyLeadToken(token, id, 'test-only-secret')).resolves.toBe(true);
    await expect(
      verifyLeadToken(token, '550e8400-e29b-41d4-a716-446655440001', 'test-only-secret'),
    ).resolves.toBe(false);
  });
});
