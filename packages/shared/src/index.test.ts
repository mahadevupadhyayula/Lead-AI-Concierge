import { describe, expect, it } from 'vitest';
import funnel from '../../../configs/workflow-audit.json' with { type: 'json' };
import {
  FunnelConfigurationSchema,
  deterministicSummary,
  prefillAnswersFromQuery,
  validateAnswer,
  validateFunnelAnswers,
} from './index.js';

const config = FunnelConfigurationSchema.parse(funnel);
const answers = Object.fromEntries(
  config.steps.map((step) => [
    step.id,
    step.type === 'multi_select'
      ? [step.options![0].id]
      : step.type === 'email'
        ? 'ada@acme.test'
        : step.type === 'text'
          ? 'Ada'
          : step.options![0].id,
  ]),
);

describe('Lead AI Concierge funnel domain', () => {
  it('accepts the exact 14-question requirements funnel', () =>
    expect(config.steps).toHaveLength(14));

  it('rejects invalid option ids', () => {
    const challenge = config.steps.find((step) => step.id === 'challenge')!;
    expect(() => validateAnswer(challenge, 'invented')).toThrow('Unknown option');
  });

  it('requires at least one multi-select option', () => {
    const inputTypes = config.steps.find((step) => step.id === 'input_types')!;
    expect(() => validateAnswer(inputTypes, [])).toThrow();
  });

  it('requires every required step', () => {
    const incomplete = { ...answers };
    delete incomplete.systems;
    expect(() => validateFunnelAnswers(config, incomplete)).toThrow(
      'Required answer missing: systems',
    );
  });

  it.each([
    'challenge',
    'owning_team',
    'role',
    'workflow_pillar',
    'input_types',
    'desired_outcome',
    'frequency',
    'primary_risk',
    'systems',
  ])('requires and accepts Other text for %s', (stepId) => {
    const step = config.steps.find((item) => item.id === stepId)!;
    const selected = step.type === 'multi_select' ? ['other'] : 'other';
    const withOther = { ...answers, [stepId]: selected };
    expect(() => validateFunnelAnswers(config, withOther)).toThrow(
      `Other answer required: ${stepId}`,
    );
    expect(
      validateFunnelAnswers(config, withOther, { [stepId]: 'A specific custom workflow' })
        .otherAnswers[stepId],
    ).toBe('A specific custom workflow');
  });

  it('rejects Other text when Other was not selected', () =>
    expect(() => validateFunnelAnswers(config, answers, { challenge: 'Not selected' })).toThrow(
      'Unexpected other answer: challenge',
    ));

  it('prefills engagement from ?engagement=prototype and ignores invalid query values', () => {
    expect(prefillAnswersFromQuery(config, '?engagement=prototype')).toEqual({
      engagement: 'prototype',
    });
    expect(prefillAnswersFromQuery(config, '?engagement=invalid')).toEqual({});
  });

  it('creates a deterministic summary from validated option ids', () => {
    const validated = validateFunnelAnswers(config, answers);
    expect(
      deterministicSummary(config, validated, {
        name: 'Ada',
        company: 'Acme',
        email: 'ada@acme.test',
      }),
    ).toBe(
      'Ada at Acme is looking to help Revenue / Sales with Bring scattered information into one workflow. The workflow involves Customer tickets or conversations and should result in Make a decision. Approval requirement: Yes, always.',
    );
  });
});
