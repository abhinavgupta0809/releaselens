import { z } from 'zod';

// Flow DSL (BUILD_PLAN §6.3). Strict objects: unknown keys and unknown step
// types are rejected so nothing executable can ride along in a flow.
// alert/status: confirmation and error messages that real apps announce (decision 0004).
const AllowedRoleSchema = z.enum(['button', 'link', 'heading', 'textbox', 'checkbox', 'alert', 'status']);

export const TargetSchema = z.discriminatedUnion('by', [
  z.strictObject({ by: z.literal('role'), role: AllowedRoleSchema, name: z.string().min(1), exact: z.boolean() }),
  z.strictObject({ by: z.literal('label'), text: z.string().min(1), exact: z.boolean() }),
  z.strictObject({ by: z.literal('testId'), value: z.string().min(1) }),
]);
export type Target = z.infer<typeof TargetSchema>;

const StepId = z.string().regex(/^[a-z0-9-]{1,64}$/);
const RelativePath = z.string().startsWith('/').refine((p) => !p.includes('://') && !p.startsWith('//'), {
  message: 'navigate path must be relative to the approved origin',
});

export const StepSchema = z.discriminatedUnion('type', [
  z.strictObject({ id: StepId, type: z.literal('navigate'), path: RelativePath }),
  z.strictObject({ id: StepId, type: z.literal('activate'), target: TargetSchema }),
  z.strictObject({ id: StepId, type: z.literal('enterText'), target: TargetSchema, valueRef: z.string().regex(/^fixture\.[A-Za-z0-9_]+$/) }),
  z.strictObject({ id: StepId, type: z.literal('checkpoint'), label: z.string().min(1) }),
  z.strictObject({ id: StepId, type: z.literal('assertVisible'), target: TargetSchema }),
]);
export type Step = z.infer<typeof StepSchema>;

export const FlowSchema = z.strictObject({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  name: z.string().min(1),
  task: z.string().min(1),
  fixtureRef: z.string().min(1),
  steps: z.array(StepSchema).min(1),
});
export type Flow = z.infer<typeof FlowSchema>;
