import type {
  ExecutionAttempt, FailureReason, ProfilePair, Side, Step, StepObservation, Target, TargetFacts,
} from '@releaselens/contracts';

/**
 * Plain-English translation of browser execution records for a product
 * manager. Deterministic: no model call, no network, browser-safe (types only
 * from contracts). Every sentence restates a recorded status or failure
 * reason; nothing here claims a cause in code or that a release is fine.
 */

/**
 * Keyboard-profile reasons from the keyboard branch. Listed here so the maps
 * below are exhaustive before and after that merge (the union de-duplicates
 * once FailureReason includes them).
 */
export type KeyboardFailureReason = 'not_keyboard_reachable' | 'not_keyboard_activatable' | 'unsupported_action';
export type AnyFailureReason = FailureReason | KeyboardFailureReason;

const reasonOf = (step: StepObservation | undefined): AnyFailureReason | null => (step?.failure?.reason as AnyFailureReason | undefined) ?? null;

/** A step the runner could not perform under this profile: shown as not supported, never failed or passed. */
export const isUnsupportedStep = (step: StepObservation | undefined) => reasonOf(step) === 'unsupported_action';

const hasUnsupportedStep = (pair: ProfilePair) =>
  [pair.baseline, pair.candidate].some((a) => (a?.status as string | undefined) === 'unsupported' || a?.steps.some(isUnsupportedStep));

/** How one check (the test case under one profile, old vs new) is labelled for a PM. */
export type CheckState =
  | 'passed' // the new version completed the task under this profile
  | 'new_problem' // the old version completed it, the new version did not
  | 'already_broken' // both versions failed at the same step
  | 'needs_look' // the outcome could not be classified without a person looking
  | 'couldnt_run' // infrastructure, cancellation, or no execution recorded
  | 'not_supported' // the profile cannot be executed honestly yet
  | 'running'; // results are not in yet

export const CHECK_STATES: CheckState[] = [
  'new_problem', 'already_broken', 'needs_look', 'couldnt_run', 'not_supported', 'running', 'passed',
];

export function checkState(pair: ProfilePair, runActive = false): CheckState {
  if (pair.verification === 'unsupported') return 'not_supported';
  // A real failure observed before an unsupported step still counts; otherwise the check is not supported.
  if (hasUnsupportedStep(pair) && pair.comparison !== 'observed_regression' && pair.comparison !== 'preexisting_failure') return 'not_supported';
  switch (pair.comparison) {
    case 'no_detected_regression':
    case 'improvement':
      return 'passed';
    case 'observed_regression':
      return 'new_problem';
    case 'preexisting_failure':
      return 'already_broken';
    case 'suspected_regression':
      return 'needs_look';
    case 'inconclusive':
      return pair.comparisonNote === 'infrastructure' ? 'couldnt_run' : 'needs_look';
    case null:
      return runActive ? 'running' : 'couldnt_run';
  }
}

export type CheckCounts = Record<CheckState, number> & { total: number; failedOnNew: number };

export function countChecks(pairs: ProfilePair[], runActive = false): CheckCounts {
  const counts = Object.fromEntries(CHECK_STATES.map((s) => [s, 0])) as Record<CheckState, number>;
  for (const p of pairs) counts[checkState(p, runActive)]++;
  return { ...counts, total: pairs.length, failedOnNew: counts.new_problem + counts.already_broken };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The verdict line: counts only. It never says the release is fine; when
 * nothing failed it still names what was not tested.
 */
export function verdictHeadline(counts: CheckCounts): string {
  const parts = [`${counts.failedOnNew} of ${plural(counts.total, 'check')} failed on the new version`];
  if (counts.needs_look) parts.push(`${counts.needs_look} ${counts.needs_look === 1 ? 'needs' : 'need'} a look`);
  if (counts.couldnt_run) parts.push(`${counts.couldnt_run} couldn't run`);
  if (counts.not_supported) parts.push(`${counts.not_supported} not supported`);
  if (counts.running) parts.push(`${counts.running} still running`);
  return parts.join(' · ');
}

// ---------------------------------------------------------------------------
// Elements and steps in words

const ROLE_NOUN: Record<string, string> = {
  button: 'button', link: 'link', heading: 'heading', textbox: 'text box', checkbox: 'checkbox', alert: 'message', status: 'message',
};

/** "the "Place order" button" from a flow target. */
export function describeTargetPlainly(target: Target): string {
  if (target.by === 'role') return `the "${target.name}" ${ROLE_NOUN[target.role] ?? target.role}`;
  if (target.by === 'label') return `the "${target.text}" field`;
  return `the element with test ID "${target.value}"`;
}

/**
 * Fallback when the flow definition is not at hand: the runner's failure
 * messages name the target as `button "Place order"` or `field labelled "Address"`.
 */
function targetFromMessage(message: string | undefined): string | null {
  if (!message) return null;
  const role = message.match(/\b(button|link|heading|textbox|checkbox|alert|status) "([^"]+)"/);
  if (role) return `the "${role[2]}" ${ROLE_NOUN[role[1]!]}`;
  const label = message.match(/field labelled "([^"]+)"/);
  if (label) return `the "${label[1]}" field`;
  const testId = message.match(/test ID "([^"]+)"/);
  if (testId) return `the element with test ID "${testId[1]}"`;
  return null;
}

function elementFor(step: StepObservation | undefined, flowStep: Step | undefined): string {
  if (flowStep && 'target' in flowStep) return describeTargetPlainly(flowStep.target);
  return targetFromMessage(step?.failure?.message) ?? 'the element this step looks for';
}

/** What the step tries to do, in words: "use the "Place order" button". */
export function describeStepPlainly(stepType: string, flowStep?: Step, observed?: StepObservation): string {
  const el = elementFor(observed, flowStep);
  switch (flowStep?.type ?? stepType) {
    case 'navigate':
      return flowStep?.type === 'navigate' ? `open the page ${flowStep.path}` : 'open the starting page';
    case 'activate':
      return `use ${el}`;
    case 'enterText':
      return `fill in ${el}`;
    case 'checkpoint':
      return flowStep?.type === 'checkpoint' ? `reach "${flowStep.label}"` : 'reach a checkpoint';
    case 'assertVisible':
      return `check that ${el} appears`;
    default:
      return `run a "${stepType}" step`;
  }
}

// ---------------------------------------------------------------------------
// Profiles in words. Data-driven: unknown profile ids fall back to their label.

const PROFILE_PHRASE: Partial<Record<string, string>> = {
  standard: 'a mouse on a 1280×960 screen',
  reflow320: 'a narrow 320px-wide window (a reflow emulation, not real browser zoom)',
  small_screen: 'a small phone-sized window (390px wide; not a real phone)',
  zoom300: 'browser zoom at 300%',
  zoom400: 'browser zoom at 400%',
  keyboard: 'only a keyboard',
  double_press: 'a mouse, pressing the last button twice quickly',
  pointer_cancel: 'a pointer that slides off a control before releasing (a mis-press)',
};

export const profilePhrase = (pair: Pick<ProfilePair, 'profileId' | 'label'>) =>
  PROFILE_PHRASE[pair.profileId] ?? `the setup "${pair.label}"`;

// ---------------------------------------------------------------------------
// Failure reasons in words

/** What happened on one side at the step, as a clause ("the "Place order" button couldn't be found"). */
function failureClause(reason: AnyFailureReason, el: string, stepType: string, facts: TargetFacts | null, step?: StepObservation): string {
  const use = stepType === 'enterText' ? 'typed into' : 'clicked';
  switch (reason) {
    case 'target_disabled':
      return `${el} was on the page but stayed switched off (disabled) and couldn't be ${use}`;
    case 'target_hidden':
      return `${el} was in the page but not visible on screen and couldn't be ${use}`;
    case 'target_missing':
      return `${el} couldn't be found`;
    case 'target_ambiguous':
      return `${facts ? `${facts.matchCount} elements` : 'more than one element'} matched ${el}, so the test couldn't tell which one to use`;
    case 'action_timeout':
      return `${el} was visible and enabled, but ${stepType === 'enterText' ? 'typing into it' : 'clicking it'} didn't finish in time`;
    case 'assertion_timeout':
      return `${el} never appeared`;
    case 'navigation_error':
      return `the page couldn't be loaded`;
    case 'browser_error':
      return `the test browser hit an error`;
    case 'cancelled':
      return `the run was cancelled during this step`;
    case 'not_keyboard_reachable':
      return `pressing Tab never landed on ${el}`;
    case 'not_keyboard_activatable': {
      const key = keyboardOf(step)?.activationKey;
      return `${el} could be reached with Tab, but pressing ${typeof key === 'string' && key ? key : 'Enter or Space'} did nothing`;
    }
    case 'unsupported_action':
      return `this kind of step can't be done with this setup yet`;
    case 'target_covered':
      return `${el} was on the page, but something else covered it and took the press`;
    case 'repeated_submission':
      return `pressing ${el} twice quickly sent the same request ${step?.doublePress?.sent ?? 'several'} times`;
    case 'pointer_not_cancellable':
      return `${el} ${actedPhrase(step)}`;
  }
}

type ImpactKind = 'blocked' | 'unclear_target' | 'no_result' | 'unknown' | 'no_cancel' | 'repeated';

const IMPACT_OF: Record<AnyFailureReason, ImpactKind> = {
  target_disabled: 'blocked',
  target_hidden: 'blocked',
  action_timeout: 'blocked',
  assertion_timeout: 'blocked',
  target_missing: 'unclear_target',
  target_ambiguous: 'unclear_target',
  navigation_error: 'no_result',
  browser_error: 'no_result',
  cancelled: 'no_result',
  not_keyboard_reachable: 'blocked',
  not_keyboard_activatable: 'blocked',
  unsupported_action: 'unknown',
  pointer_not_cancellable: 'no_cancel',
  target_covered: 'blocked',
  repeated_submission: 'repeated',
};

/** What the slide-off probe saw, without claiming more than its phase (decision 0009). */
function actedPhrase(step: StepObservation | undefined): string {
  const acted = (step as { pointerCancellation?: { actedOn?: unknown } } | undefined)?.pointerCancellation?.actedOn;
  if (acted === 'press') return 'acted as soon as it was pressed, before the pointer was released';
  if (acted === 'release_outside') return 'acted when the pointer was released, even though it had slid off the control first';
  return 'still acted, even though the pointer slid off it before release';
}

// ---------------------------------------------------------------------------
// Keyboard evidence (optional step fields from the keyboard branch). Read
// defensively: the shape is owned by the runner, and is shown, never judged.

type KeyboardEvidence = { focusSequence?: unknown; activationKey?: unknown; activationEffect?: unknown };

function keyboardOf(step: StepObservation | undefined): KeyboardEvidence | null {
  const k = (step as Record<string, unknown> | undefined)?.keyboard;
  return k && typeof k === 'object' ? (k as KeyboardEvidence) : null;
}

const extra = (step: StepObservation | undefined, key: 'keyboard' | 'targetSize' | 'pointerCancellation'): unknown =>
  (step as Record<string, unknown> | undefined)?.[key] ?? null;

/** Each Tab stop as `role "name"`. */
export function focusStops(step: StepObservation | undefined): string[] {
  const seq = keyboardOf(step)?.focusSequence;
  if (!Array.isArray(seq)) return [];
  return seq.map((stop) => {
    if (typeof stop === 'string') return stop;
    if (stop && typeof stop === 'object') {
      const { role, name } = stop as { role?: unknown; name?: unknown };
      return [typeof role === 'string' ? role : '', typeof name === 'string' && name ? `"${name}"` : ''].filter(Boolean).join(' ') || '(unnamed)';
    }
    return String(stop);
  });
}

const MAX_STOPS = 8;

/** A plain line about the recorded Tab stops, for not_keyboard_reachable. Only states what the sequence contains. */
function focusNote(step: StepObservation | undefined, flowStep: Step | undefined): string | null {
  const stops = focusStops(step);
  if (!stops.length) return null;
  const shown = stops.slice(0, MAX_STOPS).join(' → ') + (stops.length > MAX_STOPS ? ` → … (${stops.length} stops in all)` : ` (${stops.length} ${stops.length === 1 ? 'stop' : 'stops'})`);
  const name = flowStep && 'target' in flowStep && flowStep.target.by === 'role' ? flowStep.target.name : null;
  const absent = name && !stops.some((s) => s.includes(`"${name}"`));
  return `Tab went through: ${shown}.${absent ? ` "${name}" was not one of the stops.` : ''}`;
}

// ---------------------------------------------------------------------------
// The translation

/** The recorded error, unchanged, for engineers. */
export type TechnicalRecord = {
  side: Side;
  stepId: string;
  stepType: string;
  status: StepObservation['status'];
  reason: AnyFailureReason | null;
  message: string | null;
  targetFacts: TargetFacts | null;
  attemptError: { code: string; message: string } | null;
  /** Keyboard evidence (focus sequence, activation key, observed effect), verbatim. */
  keyboard: unknown;
  /** WCAG 2.5.2 slide-off probe (press point, release point, effect), verbatim. */
  pointerCancellation: unknown;
  /** WCAG 2.5.8 target-size measurement, verbatim. Evidence only; never a failure. */
  targetSize: unknown;
};

export type PlainEnglishFailure = {
  state: CheckState;
  stepId: string | null;
  stepNumber: number | null;
  totalSteps: number | null;
  /** One sentence a PM can read: what happened on the new version, then the old. */
  headline: string;
  /** What this means for users, limited to what the test observed. */
  userImpact: string;
  /** A short factual note from extra evidence (e.g. the recorded Tab stops), or null. */
  evidenceNote: string | null;
  /** Verbatim records for engineers; never rewritten. */
  technical: TechnicalRecord[];
};

export type TranslateOptions = {
  /** Flow step definitions by step ID, when known, for element names. */
  flowSteps?: Record<string, Step>;
  /** The task the test case performs, e.g. "Buy one item using the prepared test account". */
  task?: string;
  runActive?: boolean;
};

const stepOf = (a: ExecutionAttempt | null, id: string) => a?.steps.find((s) => s.stepId === id);

function technical(a: ExecutionAttempt | null, stepId: string): TechnicalRecord | null {
  if (!a) return null;
  const s = stepOf(a, stepId);
  if (!s) return null;
  return {
    side: a.side, stepId, stepType: s.stepType, status: s.status, reason: reasonOf(s),
    message: s.failure?.message ?? null, targetFacts: s.targetFacts, attemptError: a.error,
    keyboard: extra(s, 'keyboard'), targetSize: extra(s, 'targetSize'), pointerCancellation: extra(s, 'pointerCancellation'),
  };
}

/** The step a PM should look at for this pair: the new version's first failure, else the old version's. */
export function focusStepId(pair: ProfilePair): string | null {
  const failed = (a: ExecutionAttempt | null) => a?.steps.find((s) => s.status === 'failed')?.stepId ?? null;
  const unsupported = (a: ExecutionAttempt | null) => a?.steps.find(isUnsupportedStep)?.stepId ?? null;
  return failed(pair.candidate) ?? failed(pair.baseline) ?? unsupported(pair.candidate) ?? unsupported(pair.baseline) ?? null;
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const taskPhrase = (task?: string) => (task ? `"${lowerFirst(task.replace(/\.$/, ''))}"` : 'the task');

function stepRef(attempt: ExecutionAttempt, stepId: string): { n: number; total: number } {
  return { n: attempt.steps.findIndex((s) => s.stepId === stepId) + 1, total: attempt.steps.length };
}

function baselineSentence(pair: ProfilePair, stepId: string, candidateReason: AnyFailureReason | null): string {
  const b = stepOf(pair.baseline, stepId);
  if (!pair.baseline || !b) return "The old version wasn't run for this check, so there's nothing to compare with.";
  if (b.status === 'passed') return 'On the old version, the same step worked.';
  if (isUnsupportedStep(b)) return 'On the old version, this step was not supported with this setup, so there is nothing to compare with.';
  if (b.status === 'not_executed') return "On the old version, this step wasn't reached, so there's nothing to compare with.";
  if (reasonOf(b) && reasonOf(b) === candidateReason) return 'The old version failed at the same step, the same way.';
  return 'On the old version, this step failed too, for a different reason.';
}

function impactSentence(kind: ImpactKind, pair: ProfilePair, n: number, opts: TranslateOptions, baselinePassed: boolean): string {
  const who = profilePhrase(pair);
  switch (kind) {
    case 'blocked':
      return (
        `In this test, someone using ${who} couldn't get past step ${n}, so they couldn't finish ${taskPhrase(opts.task)}.` +
        (baselinePassed ? ' On the old version they could.' : '') +
        ' This is what an automated browser saw; try the step yourself to confirm.'
      );
    case 'unclear_target':
      return (
        "This could be a real problem for users or a test that needs updating: the test couldn't find the exact element it looks for. " +
        'Check the new version by hand before deciding.'
      );
    case 'no_result':
      return "This says nothing about users yet. The test didn't run properly, so this check has no result. Run it again.";
    case 'unknown':
      return "Unknown. This step was never tried, so there's no evidence either way.";
    case 'repeated':
      return (
        `In this test, two quick presses at step ${n} sent the same request more than once, so the task may be done twice.` +
        (baselinePassed ? ' On the old version the second press changed nothing.' : '') +
        ' This is what the browser sent; whether a server ignores the second request was not tested.'
      );
    case 'no_cancel':
      return (
        `In this test, a mis-press at step ${n} still went through: the pointer slid off before release, which should cancel a press (WCAG 2.5.2). ` +
        'A mistaken press there, for example from a hand tremor, can\'t be taken back.' +
        (baselinePassed ? ' On the old version, sliding off cancelled it.' : '') +
        ' This is what an automated browser saw, not a study with people who have tremors.'
      );
  }
}

/**
 * Translate one step observation on one pair. Covers every failure reason,
 * not-executed steps, and old-version-only failures.
 */
export function translateStep(pair: ProfilePair, stepId: string, opts: TranslateOptions = {}): PlainEnglishFailure {
  const state = checkState(pair, opts.runActive);
  const flowStep = opts.flowSteps?.[stepId];
  const cand = stepOf(pair.candidate, stepId);
  const base = stepOf(pair.baseline, stepId);
  const attempt = cand ? pair.candidate! : pair.baseline!;
  const ref = attempt ? stepRef(attempt, stepId) : { n: 0, total: 0 };
  const tech = [technical(pair.candidate, stepId), technical(pair.baseline, stepId)].filter((t): t is TechnicalRecord => t !== null);
  const out = (headline: string, userImpact: string, evidenceNote: string | null = null): PlainEnglishFailure => ({
    state, stepId, stepNumber: ref.n || null, totalSteps: ref.total || null, headline, userImpact, evidenceNote, technical: tech,
  });
  const stepType = cand?.stepType ?? base?.stepType ?? flowStep?.type ?? 'unknown';
  const what = describeStepPlainly(stepType, flowStep, cand?.failure ? cand : base);

  // The new version failed at this step.
  if (cand?.status === 'failed' && cand.failure) {
    const reason = reasonOf(cand)!;
    const el = elementFor(cand, flowStep);
    const where = `The test stopped at step ${ref.n} of ${ref.total} (${what}).`;
    const headline = reason === 'not_keyboard_reachable'
      ? `Someone using only a keyboard can't reach ${el} on the new version: pressing Tab never landed on it. ${where} ` + baselineSentence(pair, stepId, reason)
      : reason === 'pointer_not_cancellable'
      ? `Someone who presses ${el} by mistake, for example because of a hand tremor, can't cancel it on the new version: it ${actedPhrase(cand)}. ${where} ` + baselineSentence(pair, stepId, reason)
      : `On the new version, ${failureClause(reason, el, stepType, cand.targetFacts, cand)}, so the test stopped at step ${ref.n} of ${ref.total} (${what}). ` +
        baselineSentence(pair, stepId, reason);
    const note = reason === 'not_keyboard_reachable' ? focusNote(cand, flowStep) : null;
    return out(headline, impactSentence(IMPACT_OF[reason] ?? 'unknown', pair, ref.n, opts, base?.status === 'passed'), note);
  }

  // A step this profile cannot perform (keyboard branch): not supported, never failed or passed.
  if (isUnsupportedStep(cand) || (!cand && isUnsupportedStep(base))) {
    return out(
      `Step ${ref.n} of ${ref.total} (${what}) wasn't run using ${profilePhrase(pair)}: ReleaseLens can't do this kind of step that way yet, ` +
        "so it's marked not supported rather than passed or failed.",
      "Unknown. This step wasn't tested with this setup, so check it another way.",
    );
  }

  // The new version never ran this step.
  if (cand?.status === 'not_executed') {
    const why = cand.failure?.reason === 'cancelled'
      ? 'because the run was cancelled'
      : pair.candidate?.steps.some((s) => s.status === 'failed')
        ? 'because an earlier step stopped the test'
        : "because the test didn't get that far";
    return out(
      `On the new version, step ${ref.n} of ${ref.total} (${what}) wasn't run ${why}. It hasn't passed or failed.`,
      impactSentence('unknown', pair, ref.n, opts, false),
    );
  }

  // Only the old version failed here; the new version got past it.
  if (base?.status === 'failed' && base.failure && cand?.status === 'passed') {
    const el = elementFor(base, flowStep);
    return out(
      `On the old version, ${failureClause(base.failure.reason, el, stepType, base.targetFacts)} at step ${ref.n} of ${ref.total} (${what}). ` +
        'On the new version, the same step worked.',
      'In this test the new version did better at this step than the old one.',
    );
  }

  if (cand?.status === 'passed') {
    return out(`Step ${ref.n} of ${ref.total} (${what}) worked on the new version.`, 'No problem was seen at this step in this test.');
  }

  // No candidate record of this step at all.
  return out(
    `The new version has no record of step "${stepId}", so this step wasn't tested.`,
    impactSentence('unknown', pair, ref.n, opts, false),
  );
}

/**
 * One translation per check that needs attention, or null when it passed.
 * Unsupported and never-run checks get a profile-level explanation.
 */
export function translatePair(pair: ProfilePair, opts: TranslateOptions = {}): PlainEnglishFailure | null {
  const state = checkState(pair, opts.runActive);
  const profileLevel = (headline: string, userImpact: string): PlainEnglishFailure => {
    const tech = [pair.candidate, pair.baseline].flatMap((a): TechnicalRecord[] =>
      a?.error ? [{ side: a.side, stepId: '', stepType: '', status: 'not_executed', reason: null, message: null, targetFacts: null, attemptError: a.error, keyboard: null, targetSize: null, pointerCancellation: null }] : [],
    );
    return { state, stepId: null, stepNumber: null, totalSteps: null, headline, userImpact, evidenceNote: null, technical: tech };
  };

  if (state === 'not_supported' && pair.verification !== 'unsupported') {
    const stepId = focusStepId(pair);
    if (stepId) return translateStep(pair, stepId, opts);
  }
  if (state === 'not_supported') {
    return profileLevel(
      `This check wasn't run under ${profilePhrase(pair)}. ReleaseLens can't run this setup reliably yet, so it was skipped instead of guessed.`,
      'Unknown. Nothing was tested for people who rely on this setup, so test it another way before relying on it.',
    );
  }
  if (state === 'running') return null;

  if (state === 'passed') return null;
  const stepId = focusStepId(pair);
  if (stepId) return translateStep(pair, stepId, opts);

  // Nothing failed at a step, but the check has no usable result.
  const err = pair.candidate?.error ?? pair.baseline?.error;
  if (!pair.baseline || !pair.candidate) {
    return profileLevel(
      `This check has no result: ${!pair.candidate && !pair.baseline ? 'neither version was' : !pair.candidate ? 'the new version was not' : 'the old version was not'} run under ${profilePhrase(pair)}.`,
      "Unknown. Without both versions there's nothing to compare.",
    );
  }
  if (pair.comparisonNote === 'deployment_changed') {
    return profileLevel(
      'The new version changed while this check was running, so the two results may not belong to the same build.',
      'Unknown. Run the check again once the deployment has settled.',
    );
  }
  return profileLevel(
    `This check didn't produce a clear result${err ? ': the test hit a problem before any step failed' : ''}.`,
    impactSentence('no_result', pair, 0, opts, false),
  );
}

export * from './a11y-diff';
