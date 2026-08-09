import { describe, expect, it } from 'vitest';
import { deterministicSummary, validateAnswer } from './index.js';
describe('shared contracts', () => {
  it('rejects options outside configured list', () =>
    expect(() =>
      validateAnswer(
        {
          id: 'team',
          type: 'single_select',
          prompt: 'x',
          required: true,
          options: [{ id: 'sales', label: 'Sales' }],
        },
        'admin',
      ),
    ).toThrow('Unknown option'));
  it('creates a deterministic summary', () =>
    expect(
      deterministicSummary({
        contact: { name: 'Ada', company: 'Acme', email: 'ada@acme.test' },
        answers: {
          owning_team: 'Sales',
          challenge: 'manual review',
          input_types: ['tickets'],
          desired_outcome: 'prioritize work',
        },
      }),
    ).toContain('Ada at Acme'));
});
