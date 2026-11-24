import { z } from 'zod';
import { FlowSchema, StepSchema, type Step } from './flow';

// Test case library (P2-01, decision 0005). A test case is a named, versioned
// flow. Versions are immutable: editing saves a new version, and a run keeps
// the exact flow (and its hash) it executed, so old runs still point at the
// version they ran. Built-in test cases ship from fixtures/flows and are read-only.

export const TestCaseIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{0,47}$/);

const Timestamp = z.iso.datetime();

/** What the editor sends. The server assigns schemaVersion and the flow id. */
export const TestCaseDraftSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  task: z.string().trim().min(1).max(500),
  fixtureRef: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
  steps: z.array(StepSchema).min(1).max(100),
}).superRefine((draft, ctx) => {
  const seen = new Map<string, number>();
  draft.steps.forEach((s, i) => {
    if (seen.has(s.id)) ctx.addIssue({ code: 'custom', path: ['steps', i, 'id'], message: 'duplicate_step_id' });
    else seen.set(s.id, i);
  });
});
export type TestCaseDraft = z.infer<typeof TestCaseDraftSchema>;

export const CreateTestCaseInputSchema = z.strictObject({ draft: TestCaseDraftSchema });
export type CreateTestCaseInput = z.infer<typeof CreateTestCaseInputSchema>;

/** basedOnVersion must be the latest version; otherwise someone saved in between and the save is refused. */
export const SaveTestCaseVersionInputSchema = z.strictObject({
  basedOnVersion: z.number().int().min(1),
  draft: TestCaseDraftSchema,
});
export type SaveTestCaseVersionInput = z.infer<typeof SaveTestCaseVersionInputSchema>;

export const TestCaseVersionSchema = z.strictObject({
  schemaVersion: z.literal(1),
  testCaseId: TestCaseIdSchema,
  version: z.number().int().min(1),
  flow: FlowSchema,
  flowHash: z.string(),
  /** null for built-in test cases, which ship with the app rather than being saved. */
  createdAt: Timestamp.nullable(),
});
export type TestCaseVersion = z.infer<typeof TestCaseVersionSchema>;

export const TestCaseSourceSchema = z.enum(['builtin', 'saved']);
export type TestCaseSource = z.infer<typeof TestCaseSourceSchema>;

export type TestCaseSummary = {
  id: string;
  source: TestCaseSource;
  name: string;
  task: string;
  latestVersion: number;
  stepCount: number;
  updatedAt: string | null;
};

export type TestCaseView = {
  id: string;
  source: TestCaseSource;
  /** Oldest first. */
  versions: TestCaseVersion[];
};

export const draftFromFlow = (flow: z.infer<typeof FlowSchema>): TestCaseDraft => ({
  name: flow.name, task: flow.task, fixtureRef: flow.fixtureRef, steps: flow.steps,
});

// ---------------------------------------------------------------------------
// Plain-English validation. Turns Zod issues on a draft into messages a PM can
// act on, keyed by a field the editor can place them next to. Never shows a raw
// Zod path or pattern.

export type DraftProblem = {
  /** 'name' | 'task' | 'fixtureRef' | 'steps' | 'step:<index>' | 'step:<index>:<field>' | 'draft' */
  field: string;
  message: string;
};

export const STEP_KIND_LABEL: Record<Step['type'], string> = {
  navigate: 'Go to page',
  activate: 'Click',
  enterText: 'Type',
  assertVisible: 'Check visible',
  checkpoint: 'Checkpoint',
};

type Issue = { code: string; path: PropertyKey[]; message: string; keys?: string[]; options?: unknown[]; minimum?: unknown; maximum?: unknown; origin?: string };

const SUPPORTED_KINDS = 'Go to page, Click, Type, Check visible or Checkpoint';

function stepFieldMessage(n: number, kind: string, field: string, issue: Issue): string {
  const s = `Step ${n}${kind ? ` (${kind})` : ''}`;
  const tooLong = issue.code === 'too_big';
  switch (field) {
    case 'path':
      return `${s}: the page address must start with / and stay on the site being tested, for example /checkout.`;
    case 'name':
      return tooLong ? `${s}: the name is too long.` : `${s}: type the name shown on the screen, for example Place order.`;
    case 'text':
      return `${s}: type the field's label as it appears on the screen, for example Email.`;
    case 'value':
      return `${s}: type the test id the engineers gave this element.`;
    case 'valueRef':
      return `${s}: name the test value with letters, numbers or underscores only, for example email or full_name.`;
    case 'label':
      return `${s}: describe what should be true at this point, for example Order ready to submit.`;
    case 'role':
      return `${s}: choose what kind of thing to look for.`;
    case 'by':
      return `${s}: ReleaseLens can find things only by their role and name, their label, or a test id.`;
    case 'id':
      return issue.message === 'duplicate_step_id'
        ? `${s}: another step already uses this step id. Each step needs its own id.`
        : `${s}: the step id may use only lowercase letters, numbers and dashes.`;
    case 'exact':
      return `${s}: choose whether the name must match exactly.`;
    default:
      return `${s} has a problem that ReleaseLens cannot describe yet. Open the engineer view to see the details.`;
  }
}

export function describeDraftProblem(issue: Issue, input?: unknown): DraftProblem {
  const [head, index, ...rest] = issue.path;
  const stepType = typeof index === 'number'
    ? (input as { steps?: { type?: unknown }[] } | null)?.steps?.[index]?.type
    : undefined;
  const kind = typeof stepType === 'string' && stepType in STEP_KIND_LABEL ? STEP_KIND_LABEL[stepType as Step['type']] : '';
  if (issue.code === 'unrecognized_keys') {
    const keys = (issue.keys ?? []).join(', ');
    if (head === 'steps' && typeof index === 'number') {
      return { field: `step:${index}`, message: `Step ${index + 1} has a setting ReleaseLens does not support (${keys}). Remove it; only the listed step settings are allowed.` };
    }
    return { field: 'draft', message: `The test case has a setting ReleaseLens does not support (${keys}). Remove it.` };
  }
  switch (head) {
    case 'name':
      return { field: 'name', message: issue.code === 'too_big' ? 'The name is too long; keep it under 120 characters.' : 'Give the test case a name, for example Request a refund.' };
    case 'task':
      return { field: 'task', message: issue.code === 'too_big' ? 'The description is too long; keep it under 500 characters.' : 'Describe what the user is trying to do, in one sentence.' };
    case 'fixtureRef':
      return { field: 'fixtureRef', message: 'Name the test data file with lowercase letters, numbers and dashes only, for example my-app.' };
    case 'steps': {
      if (typeof index !== 'number') {
        return { field: 'steps', message: issue.code === 'too_big' ? 'A test case can have at most 100 steps.' : 'Add at least one step.' };
      }
      const n = index + 1;
      const field = String(rest[rest.length - 1] ?? '');
      if (rest[0] === 'type') {
        return { field: `step:${index}`, message: `Step ${n} is a kind of step ReleaseLens cannot run. Use ${SUPPORTED_KINDS}.` };
      }
      return { field: `step:${index}:${field}`, message: stepFieldMessage(n, kind, field, issue) };
    }
    default:
      return { field: 'draft', message: 'The test case is missing something ReleaseLens needs. Open the engineer view to see the details.' };
  }
}

/** Validates a draft and returns either the parsed draft or plain-English problems (one per field). */
export function checkDraft(input: unknown): { ok: true; draft: TestCaseDraft } | { ok: false; problems: DraftProblem[] } {
  const parsed = TestCaseDraftSchema.safeParse(input);
  if (parsed.success) return { ok: true, draft: parsed.data };
  const seen = new Set<string>();
  const problems: DraftProblem[] = [];
  for (const issue of parsed.error.issues as Issue[]) {
    const p = describeDraftProblem(issue, input);
    if (seen.has(p.field + p.message)) continue;
    seen.add(p.field + p.message);
    problems.push(p);
  }
  return { ok: false, problems };
}
