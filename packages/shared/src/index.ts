import { z } from 'zod';

const StepIdSchema = z.string().regex(/^[a-z_]+$/, 'Step ids must be snake_case');
const OptionIdSchema = z.string().regex(/^[a-z0-9_]+$/, 'Option ids must be snake_case');

export const FunnelOptionSchema = z.object({
  id: OptionIdSchema,
  label: z.string().trim().min(1).max(200),
  allowsOther: z.boolean().optional(),
});
export type FunnelOption = z.infer<typeof FunnelOptionSchema>;
/** @deprecated Use FunnelOptionSchema. */
export const OptionSchema = FunnelOptionSchema;

const ControlBaseSchema = z.object({
  id: StepIdSchema,
  prompt: z.string().trim().min(1).max(500),
  required: z.boolean(),
  prefillFromQuery: z.string().trim().min(1).max(100).optional(),
});
export const SingleSelectControlSchema = ControlBaseSchema.extend({
  type: z.literal('single_select'),
  options: z.array(FunnelOptionSchema).min(1),
  otherPrompt: z.string().trim().min(1).max(500).optional(),
});
export const MultiSelectControlSchema = ControlBaseSchema.extend({
  type: z.literal('multi_select'),
  options: z.array(FunnelOptionSchema).min(1),
  otherPrompt: z.string().trim().min(1).max(500).optional(),
});
export const TextControlSchema = ControlBaseSchema.extend({
  type: z.literal('text'),
});
export const EmailControlSchema = ControlBaseSchema.extend({
  type: z.literal('email'),
});
export const FunnelControlSchema = z.discriminatedUnion('type', [
  SingleSelectControlSchema,
  MultiSelectControlSchema,
  TextControlSchema,
  EmailControlSchema,
]);
export type SingleSelectControl = z.infer<typeof SingleSelectControlSchema>;
export type MultiSelectControl = z.infer<typeof MultiSelectControlSchema>;
export type TextControl = z.infer<typeof TextControlSchema>;
export type EmailControl = z.infer<typeof EmailControlSchema>;
export type FunnelControl = z.infer<typeof FunnelControlSchema>;
/** @deprecated Use FunnelControl. */
export const FunnelStepSchema = FunnelControlSchema;
/** @deprecated Use FunnelControl. */
export type FunnelStep = FunnelControl;

const unique = (values: string[]) => new Set(values).size === values.length;
export const FunnelConfigurationSchema = z
  .object({
    version: z.string().trim().min(1),
    brandName: z.string().trim().min(1),
    bookingUrl: z.string().url(),
    apiBaseUrl: z.string().url(),
    allowedOrigins: z.array(z.string().url()).min(1),
    consentVersion: z.string().trim().min(1),
    steps: z.array(FunnelControlSchema).length(14),
  })
  .superRefine((config, ctx) => {
    if (!unique(config.steps.map((step) => step.id))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['steps'],
        message: 'Step ids must be unique',
      });
    }
    config.steps.forEach((step, index) => {
      if ('options' in step && !unique(step.options.map((option) => option.id))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['steps', index, 'options'],
          message: 'Option ids must be unique',
        });
      }
    });
  });
export type FunnelConfiguration = z.infer<typeof FunnelConfigurationSchema>;
/** @deprecated Use FunnelConfiguration. */
export const ConciergeConfigSchema = FunnelConfigurationSchema;
/** @deprecated Use FunnelConfiguration. */
export type ConciergeConfig = FunnelConfiguration;

export const SingleSelectAnswerSchema = z.string().trim().min(1).max(200);
export const MultiSelectAnswerSchema = z.array(z.string().trim().min(1).max(200)).min(1);
export const TextAnswerSchema = z.string().trim().min(1).max(500);
export const EmailAnswerSchema = z.string().trim().email().max(254);
export const StepAnswerValueSchema = z.union([SingleSelectAnswerSchema, MultiSelectAnswerSchema]);
export const StepAnswersSchema = z.record(StepIdSchema, StepAnswerValueSchema);
export type StepAnswerValue = z.infer<typeof StepAnswerValueSchema>;
/** @deprecated Use StepAnswerValue. */
export type AnswerValue = StepAnswerValue;
export type StepAnswers = z.infer<typeof StepAnswersSchema>;

export const OtherAnswerSchema = z.string().trim().min(1).max(500);
export const OtherAnswersSchema = z.record(StepIdSchema, OtherAnswerSchema);
export type OtherAnswers = z.infer<typeof OtherAnswersSchema>;
/** A normalized Other selection and the text it requires. */
export const OtherAnswerBehaviorSchema = z.object({
  stepId: StepIdSchema,
  optionId: OptionIdSchema,
  text: OtherAnswerSchema,
});
export type OtherAnswerBehavior = z.infer<typeof OtherAnswerBehaviorSchema>;

export const ContactDetailsSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
  company: z.string().trim().min(1).max(150),
});
export type ContactDetails = z.infer<typeof ContactDetailsSchema>;
export const ConsentSchema = z.object({
  accepted: z.literal(true),
  version: z.string().trim().min(1),
  acceptedAt: z.string().datetime().optional(),
});
export type Consent = z.infer<typeof ConsentSchema>;
export const AttributionSchema = z.object({
  pageUrl: z.string().url(),
  referrer: z.string().url().optional(),
  utm: z.record(z.string().trim().min(1).max(200)).optional(),
  locale: z.string().max(35).optional(),
  ctaId: z.string().max(100).optional(),
});
export type Attribution = z.infer<typeof AttributionSchema>;

export const BookingStatusSchema = z.enum(['started', 'booking_opened', 'booked', 'abandoned']);
export type BookingStatus = z.infer<typeof BookingStatusSchema>;
export const BookingEventSchema = z.object({
  leadId: z.string().uuid(),
  status: BookingStatusSchema,
  occurredAt: z.string().datetime(),
});
export type BookingEvent = z.infer<typeof BookingEventSchema>;
export const LeadRecordSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  funnelVersion: z.string().trim().min(1),
  contact: ContactDetailsSchema,
  answers: StepAnswersSchema,
  otherAnswers: OtherAnswersSchema.default({}),
  summary: z.string().trim().min(1),
  attribution: AttributionSchema,
  consent: ConsentSchema,
  bookingStatus: BookingStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type LeadRecord = z.infer<typeof LeadRecordSchema>;
export const LeadInputSchema = LeadRecordSchema.pick({
  sessionId: true,
  funnelVersion: true,
  contact: true,
  answers: true,
  otherAnswers: true,
  attribution: true,
  consent: true,
});
export type LeadInput = z.infer<typeof LeadInputSchema>;

export type ValidatedFunnelAnswers = Readonly<{ answers: StepAnswers; otherAnswers: OtherAnswers }>;

function isSelectControl(
  control: FunnelControl,
): control is SingleSelectControl | MultiSelectControl {
  return control.type === 'single_select' || control.type === 'multi_select';
}

/** Validates one answer against its configured control, including option membership. */
export function validateAnswer(control: FunnelControl, value: unknown): StepAnswerValue {
  if (control.type === 'multi_select') {
    const values = MultiSelectAnswerSchema.parse(value);
    if (new Set(values).size !== values.length)
      throw new Error('Duplicate option ids are not allowed');
    if (values.some((id) => !control.options.some((option) => option.id === id)))
      throw new Error('Unknown option');
    return values;
  }
  if (control.type === 'single_select') {
    const answer = SingleSelectAnswerSchema.parse(value);
    if (!control.options.some((option) => option.id === answer)) throw new Error('Unknown option');
    return answer;
  }
  if (control.type === 'email') return EmailAnswerSchema.parse(value);
  return control.required ? TextAnswerSchema.parse(value) : z.string().trim().max(500).parse(value);
}

/** Validates the complete funnel, including required controls and every selected Other option. */
export function validateFunnelAnswers(
  configInput: unknown,
  answersInput: unknown,
  otherAnswersInput: unknown = {},
): ValidatedFunnelAnswers {
  const config = FunnelConfigurationSchema.parse(configInput);
  const rawAnswers = StepAnswersSchema.parse(answersInput);
  const otherAnswers = OtherAnswersSchema.parse(otherAnswersInput);
  const knownStepIds = new Set(config.steps.map((step) => step.id));
  for (const id of Object.keys(rawAnswers))
    if (!knownStepIds.has(id)) throw new Error(`Unknown step: ${id}`);
  for (const [id, value] of Object.entries(rawAnswers)) {
    const control = config.steps.find((step) => step.id === id)!;
    validateAnswer(control, value);
  }
  for (const control of config.steps) {
    const value = rawAnswers[control.id];
    if (control.required && (value === undefined || (Array.isArray(value) && value.length === 0))) {
      throw new Error(`Required answer missing: ${control.id}`);
    }
    if (value === undefined || !isSelectControl(control)) continue;
    const selected = Array.isArray(value) ? value : [value];
    const selectsOther = selected.some(
      (id) => control.options.find((option) => option.id === id)?.allowsOther,
    );
    if (selectsOther && !otherAnswers[control.id])
      throw new Error(`Other answer required: ${control.id}`);
    if (!selectsOther && otherAnswers[control.id])
      throw new Error(`Unexpected other answer: ${control.id}`);
  }
  for (const id of Object.keys(otherAnswers)) {
    if (!knownStepIds.has(id)) throw new Error(`Unknown other-answer step: ${id}`);
  }
  return { answers: rawAnswers, otherAnswers };
}

/** Applies valid query-string prefill values only to explicitly configured controls. */
export function prefillAnswersFromQuery(
  configInput: unknown,
  query: URLSearchParams | string,
): StepAnswers {
  const config = FunnelConfigurationSchema.parse(configInput);
  const params =
    typeof query === 'string'
      ? new URLSearchParams(query.startsWith('?') ? query.slice(1) : query)
      : query;
  const answers: StepAnswers = {};
  for (const control of config.steps) {
    if (!control.prefillFromQuery) continue;
    const value = params.get(control.prefillFromQuery);
    if (value === null) continue;
    try {
      answers[control.id] = validateAnswer(
        control,
        control.type === 'multi_select' ? value.split(',') : value,
      );
    } catch {
      // Query parameters are untrusted. Invalid values intentionally do not prefill.
    }
  }
  return answers;
}

/** Produces a stable, human-readable summary from answers already validated by validateFunnelAnswers. */
export function deterministicSummary(
  configInput: unknown,
  validated: ValidatedFunnelAnswers,
  contactInput: ContactDetails,
): string {
  const config = FunnelConfigurationSchema.parse(configInput);
  const contact = ContactDetailsSchema.parse(contactInput);
  const label = (stepId: string) => {
    const control = config.steps.find((step) => step.id === stepId);
    const answer = validated.answers[stepId];
    if (!control || !answer) return undefined;
    if (!isSelectControl(control)) return Array.isArray(answer) ? answer.join(', ') : answer;
    return (Array.isArray(answer) ? answer : [answer])
      .map((id) =>
        control.options.find((option) => option.id === id)?.allowsOther
          ? validated.otherAnswers[stepId]
          : control.options.find((option) => option.id === id)?.label,
      )
      .filter((value): value is string => Boolean(value))
      .join(', ');
  };
  return `${contact.name} at ${contact.company} is looking to help ${label('owning_team') ?? 'their team'} with ${label('challenge') ?? 'a workflow challenge'}. The workflow involves ${label('input_types') ?? 'unspecified inputs'} and should result in ${label('desired_outcome') ?? 'a clearer outcome'}.${label('approval_requirement') ? ` Approval requirement: ${label('approval_requirement')}.` : ''}`;
}
