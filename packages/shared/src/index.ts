import { z } from 'zod';

export const BookingStatusSchema = z.enum(['started', 'booking_opened', 'booked', 'abandoned']);
export type BookingStatus = z.infer<typeof BookingStatusSchema>;
export const OptionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  allowsOther: z.boolean().optional(),
});
export const FunnelStepSchema = z
  .object({
    id: z.string().regex(/^[a-z_]+$/),
    type: z.enum(['single_select', 'multi_select', 'text', 'email']),
    prompt: z.string().min(1),
    required: z.boolean(),
    options: z.array(OptionSchema).optional(),
    otherPrompt: z.string().max(500).optional(),
    prefillFromQuery: z.string().optional(),
  })
  .superRefine((step, ctx) => {
    if (['single_select', 'multi_select'].includes(step.type) && !step.options?.length)
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Select steps need options' });
  });
export type FunnelStep = z.infer<typeof FunnelStepSchema>;
export const ConciergeConfigSchema = z.object({
  version: z.string().min(1),
  brandName: z.string().min(1),
  bookingUrl: z.string().url(),
  apiBaseUrl: z.string().url(),
  allowedOrigins: z.array(z.string().url()).min(1),
  consentVersion: z.string().min(1),
  steps: z.array(FunnelStepSchema).min(1),
});
export type ConciergeConfig = z.infer<typeof ConciergeConfigSchema>;
export type AnswerValue = string | string[];
export const AttributionSchema = z.object({
  pageUrl: z.string().url(),
  referrer: z.string().url().optional(),
  utm: z.record(z.string()).optional(),
  locale: z.string().max(35).optional(),
  ctaId: z.string().max(100).optional(),
});
export const LeadInputSchema = z.object({
  sessionId: z.string().uuid(),
  funnelVersion: z.string(),
  contact: z.object({
    name: z.string().trim().min(1).max(100),
    email: z.string().email().max(254),
    company: z.string().trim().min(1).max(150),
  }),
  answers: z.record(z.union([z.string().max(200), z.array(z.string().max(200)).min(1)])),
  otherAnswers: z.record(z.string().trim().min(1).max(500)),
  attribution: AttributionSchema,
  consent: z.object({ accepted: z.literal(true), version: z.string().min(1) }),
});
export type LeadInput = z.infer<typeof LeadInputSchema>;
export function validateAnswer(
  step: z.infer<typeof FunnelStepSchema>,
  value: unknown,
): AnswerValue {
  const values =
    step.type === 'multi_select'
      ? z.array(z.string()).min(1).parse(value)
      : z
          .string()
          .min(step.required ? 1 : 0)
          .max(step.type === 'email' ? 254 : 500)
          .parse(value);
  if (step.type === 'email') z.string().email().parse(values);
  if (step.options) {
    for (const choice of Array.isArray(values) ? values : [values])
      if (!step.options.some((o) => o.id === choice)) throw new Error('Unknown option');
  }
  return values;
}
export function deterministicSummary(input: Pick<LeadInput, 'contact' | 'answers'>): string {
  const a = input.answers;
  const list = (v: AnswerValue | undefined) => (Array.isArray(v) ? v.join(', ') : v);
  const approval = a.approval_requirement
    ? ` Approval requirement: ${list(a.approval_requirement)}.`
    : '';
  return `${input.contact.name} at ${input.contact.company} is looking to help ${list(a.owning_team) ?? 'their team'} with ${list(a.challenge) ?? 'a workflow challenge'}. The workflow involves ${list(a.input_types) ?? 'unspecified inputs'} and should result in ${list(a.desired_outcome) ?? 'a clearer outcome'}.${approval}`;
}
