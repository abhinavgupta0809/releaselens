// The result as a product manager reads it: one entry per problem, not per check. Built only from what was recorded;
// the AI's words are never used here.
import { checkState, describeStepPlainly, focusStepId } from '@releaselens/analysis/plain-english';
import type { FailureReason, Finding, ProfileId, ProfilePair, Review, ReviewAction, ReviewDisposition, Run, Step } from '@releaselens/contracts';
import { candidateLabel, flowStepsById, isActive, plainHeadline, PROFILE_PLAIN, profileName, runFlow, stepOrder } from './labels';
import { findRelease, liveScreens, screenOfStep } from './prototypes';

export type Problem = {
  key: string;
  stepId: string;
  /** New in this release, or failing on both versions. */
  isNew: boolean;
  title: string;
  severity: string;
  impact: string;
  /** "Review the order (screen 4 of 5)", or the step in words when the app isn't one of ours. */
  where: string;
  expected: string;
  actual: string;
  pairs: ProfilePair[];
  findings: Finding[];
};

const quoted = (step: Step | undefined): string => {
  if (!step || !('target' in step)) return 'A control';
  const t = step.target;
  return `“${t.by === 'role' ? t.name : t.by === 'label' ? t.text : t.value}”`;
};

const TITLE: Partial<Record<FailureReason, (c: string) => string>> = {
  target_hidden: (c) => `${c} is missing from the screen`,
  target_disabled: (c) => `${c} is there but switched off`,
  target_missing: (c) => `${c} couldn’t be found`,
  not_keyboard_reachable: (c) => `${c} can’t be reached without a mouse`,
  not_keyboard_activatable: (c) => `${c} ignores the Enter key`,
  pointer_not_cancellable: (c) => `${c} goes through even if the press was a mistake`,
  target_covered: (c) => `${c} is covered by something else`,
  repeated_submission: (c) => `${c} counts twice when it’s pressed twice`,
  action_timeout: (c) => `${c} doesn’t respond`,
  assertion_timeout: (c) => `${c} never appears`,
};
const ACTUAL: Partial<Record<FailureReason, (c: string) => string>> = {
  target_hidden: (c) => `${c} is in the page but can’t be seen, so there is nothing to press.`,
  target_disabled: (c) => `${c} stays greyed out and can’t be pressed.`,
  target_missing: (c) => `The test found no ${c}.`,
  not_keyboard_reachable: (c) => `Pressing Tab moves past ${c} without ever landing on it.`,
  not_keyboard_activatable: (c) => `Tab reaches ${c}, but pressing Enter does nothing.`,
  pointer_not_cancellable: (c) => `Pressing ${c}, sliding off it and letting go still goes through.`,
  target_covered: (c) => `${c} is on the page, but something else sits on top of it and takes the press.`,
  repeated_submission: (c) => `Pressing ${c} twice quickly sends the same request more than once.`,
  action_timeout: (c) => `${c} looks normal, but using it never finishes.`,
  assertion_timeout: (c) => `${c} never shows up.`,
};

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** People, as they read in a sentence. */
const PEOPLE: Partial<Record<ProfileId, string>> = {
  standard: 'people clicking with a mouse', small_screen: 'people on a phone-sized screen', keyboard: 'people who don’t use a mouse',
  double_press: 'people who press twice', pointer_cancel: 'people whose finger or mouse slips', reflow320: 'people on a very narrow screen', zoom300: 'people zoomed in to 300%', zoom400: 'people zoomed in to 400%',
};
export const peopleOf = (pairs: ProfilePair[]) => {
  const both = pairs.some((p) => p.profileId === 'zoom300') && pairs.some((p) => p.profileId === 'zoom400');
  return list(pairs.flatMap((p) => (both && p.profileId === 'zoom400' ? [] : [both && p.profileId === 'zoom300' ? 'people zoomed in to 300% or 400%' : PEOPLE[p.profileId] ?? `people using “${profileName(p)}”`])));
};

/** "buy a bag", or the test case's own words. */
export function taskOf(run: Run): string {
  const release = run.request.target === 'custom' ? null : findRelease(run.request.candidateBuild);
  return release ? lower(release.scenario.task) : `finish “${runFlow(run)?.name ?? 'the task'}”`;
}

function whereOf(run: Run, stepId: string): string {
  const release = run.request.target === 'custom' ? null : findRelease(run.request.candidateBuild);
  if (release) {
    const screens = liveScreens(release.scenario);
    const n = screens.findIndex((s) => s.id === screenOfStep(release.scenario.id, stepId));
    if (n >= 0) return `${screens[n]!.label} (screen ${n + 1} of ${screens.length})`;
  }
  const order = stepOrder(run);
  return `${cap(describeStepPlainly('', flowStepsById(run)[stepId]))} (step ${order.indexOf(stepId) + 1} of ${order.length})`;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function problemsOf(run: Run): Problem[] {
  const steps = flowStepsById(run);
  const groups = new Map<string, Problem>();
  for (const pair of run.pairs) {
    const state = checkState(pair, isActive(run));
    if (state !== 'new_problem' && state !== 'already_broken') continue;
    const stepId = focusStepId(pair);
    if (!stepId) continue;
    const failed = pair.candidate?.steps.find((s) => s.stepId === stepId);
    const reason = failed?.failure?.reason ?? 'action_timeout';
    const key = `${state}:${stepId}:${reason}`;
    const finding = run.findings.find((f) => f.profileId === pair.profileId);
    const found = groups.get(key);
    if (found) {
      found.pairs.push(pair);
      if (finding) found.findings.push(finding);
      continue;
    }
    const c = quoted(steps[stepId]);
    groups.set(key, {
      key, stepId, isNew: state === 'new_problem', pairs: [pair], findings: finding ? [finding] : [],
      title: TITLE[reason]?.(c) ?? `The test stopped at ${c}`,
      severity: state === 'already_broken' ? 'Already broken today' : reason === 'pointer_not_cancellable' ? 'Mistakes can’t be undone' : reason === 'repeated_submission' ? 'May happen twice' : reason === 'target_missing' || reason === 'target_ambiguous' ? 'Needs a look' : 'Stops people',
      impact: '', where: whereOf(run, stepId),
      expected: reason === 'pointer_not_cancellable' ? `Sliding off ${c} before letting go cancels the press, as it does today.` : reason === 'repeated_submission' ? `The second press on ${c} is ignored, as it is today.` : `${c} works, as it does today.`,
      actual: ACTUAL[reason]?.(c) ?? failed?.failure?.message ?? 'The step did not finish.',
    });
  }
  const problems = [...groups.values()];
  for (const p of problems) {
    const people = cap(peopleOf(p.pairs));
    p.impact = !p.isNew ? `${people} can’t ${taskOf(run)} today either. This release didn’t cause it and doesn’t fix it.`
      : p.severity === 'Mistakes can’t be undone' ? `${people} can ${taskOf(run)} by accident, with no way to take the press back. Live today, sliding off cancels it. It matters most for people whose hands shake, though this was a browser test, not a study with them.`
        : p.severity === 'May happen twice' ? `${people} may ${taskOf(run)} twice. Live today, the second press is ignored. The browser sent the request twice; whether a server ignores the second one wasn’t tested.`
        : p.severity === 'Needs a look' ? `The test couldn’t carry on for ${peopleOf(p.pairs)}. It may be a real problem or a renamed control.`
          : `${people} can’t ${taskOf(run)}. Live today, they can.`;
  }
  // The widest problem first; anything new before anything old.
  return problems.sort((a, b) => Number(b.isNew) - Number(a.isNew) || b.pairs.length - a.pairs.length);
}

export type Verdict = { tone: 'bad' | 'ok' | 'unsure'; label: string; headline: string };

/** Never says a release is fine: at best, that nothing new was found in what was tried. */
export function verdictOf(run: Run, problems: Problem[]): Verdict {
  const ways = run.pairs.length;
  const fresh = problems.filter((p) => p.isNew);
  if (fresh.length > 0) return { tone: 'bad', label: fresh.length === 1 ? '1 new problem' : `${fresh.length} new problems`, headline: plainHeadline(run) ?? fresh[0]!.title };
  const clear = run.pairs.filter((p) => checkState(p) === 'passed').length;
  if (run.status === 'cancelled' || clear === 0) return { tone: 'unsure', label: 'No clear result', headline: problems.length ? `${problems[0]!.title}, and it already is today.` : 'This run didn’t produce a result you can act on.' };
  if (clear < ways) return { tone: 'unsure', label: 'No new problem, but not everything ran', headline: `No new problem found in ${clear} of the ${ways} ways we tried to ${taskOf(run)}.` };
  return { tone: 'ok', label: 'No new problem found', headline: ways === 1 ? `No new problem found in the one way we tried to ${taskOf(run)}.` : `No new problem found in the ${ways} ways we tried to ${taskOf(run)}.` };
}

const SETUP: Partial<Record<ProfileId, string>> = {
  standard: 'on a laptop, with a mouse', small_screen: 'in a window 390 pixels wide (a phone’s width)', reflow320: 'in a window 320 pixels wide',
  zoom300: 'on a laptop, with the browser zoomed to 300% (Ctrl or ⌘ and +)', zoom400: 'on a laptop, with the browser zoomed to 400% (Ctrl or ⌘ and +)',
  keyboard: 'and put the mouse away: use only Tab and Enter', double_press: 'on a laptop, with a mouse', pointer_cancel: 'with a mouse or finger',
};

/** How to see it yourself, for the first affected check. */
export function stepsToSee(run: Run, problem: Problem, pair: ProfilePair): string[] {
  const steps = flowStepsById(run);
  const order = stepOrder(run);
  const before = order.slice(0, order.indexOf(problem.stepId)).filter((id) => !['checkpoint', 'navigate', 'assertVisible'].includes(steps[id]?.type ?? ''));
  const c = quoted(steps[problem.stepId]);
  const last = pair.profileId === 'double_press' ? `Press ${c} twice, quickly.` : pair.profileId === 'pointer_cancel' ? `Press ${c}, keep holding, slide off it and let go.` : pair.profileId === 'keyboard' ? `Press Tab until you reach ${c}, then Enter.` : `Look for ${c} and press it.`;
  return [`Open ${candidateLabel(run)} ${SETUP[pair.profileId] ?? `as “${profileName(pair)}”`}.`, ...before.map((id) => `${cap(describeStepPlainly('', steps[id]))}${steps[id]?.type === 'enterText' ? ' with any test value' : ''}.`), last];
}

/** Read by a person, in one choice. Saved as the two values the records have always used. */
export const DECISIONS: { id: string; label: string; hint: string; disposition: ReviewDisposition; action: ReviewAction }[] = [
  { id: 'fix', label: 'Fix before release', hint: 'It’s real. Hold the release for it.', disposition: 'confirmed_regression', action: 'fix_before_release' },
  { id: 'later', label: 'Release, fix later', hint: 'It’s real, and it can wait.', disposition: 'confirmed_regression', action: 'backlog' },
  { id: 'look', label: 'Look into it first', hint: 'Not sure yet. Someone should check.', disposition: 'needs_investigation', action: 'investigate' },
  { id: 'intended', label: 'It’s meant to be like this', hint: 'A change we made on purpose.', disposition: 'acceptable_change', action: 'no_action' },
  { id: 'wrong', label: 'The test got it wrong', hint: 'People aren’t affected.', disposition: 'false_alarm', action: 'no_action' },
];
export const decisionOf = (r: Pick<Review, 'disposition' | 'action'> | null) => (r ? DECISIONS.find((d) => d.disposition === r.disposition && d.action === r.action) ?? null : null);

export const NOT_TESTED = [
  'Other tasks in the app. Only this one was tried.',
  'Screen readers, and real people with a disability.',
  'Real phones and other browsers. This ran in Chromium on a computer.',
];

const origin = () => (typeof window === 'undefined' ? '' : window.location.href.split('#')[0]);

/** Markdown for an issue tracker. Facts only, with the source named. */
export function ticketOf(run: Run, p: Problem): string {
  const pair = p.pairs[0]!;
  return [
    `# ${p.title}`, '', p.impact, '',
    `- **Severity:** ${p.severity}`, `- **Where:** ${p.where}`, `- **Who:** ${p.pairs.map((x) => profileName(x)).join(', ')}`, `- **Version:** ${candidateLabel(run)}`, '',
    '## Steps to see it', ...stepsToSee(run, p, pair).map((s, i) => `${i + 1}. ${s}`), '',
    `**Expected:** ${p.expected}`, `**Actual:** ${p.actual}`, '',
    `Seen by an automated browser test (run ${run.id}). Screenshots: ${origin()}`,
  ].join('\n');
}

/** A short update to paste into a message or a release note. */
export function summaryOf(run: Run, problems: Problem[], reviews: Review[]): string {
  const v = verdictOf(run, problems);
  return [
    `${candidateLabel(run)}: ${v.headline}`, '',
    ...run.pairs.map((p) => `- ${PROFILE_PLAIN[p.profileId]?.name ?? profileName(p)}: ${{ passed: 'can finish', new_problem: p.profileId === 'pointer_cancel' ? 'a mistaken press goes through' : p.profileId === 'double_press' ? 'a second press counts again' : 'can’t finish', already_broken: 'can’t finish, and can’t today', needs_look: 'needs a look', couldnt_run: 'no result', not_supported: 'not tested', running: 'still running' }[checkState(p)]}`),
    ...problems.map((p, i) => `\nProblem ${i + 1}: ${p.title}. ${p.where}. Decision: ${decisionOf(reviews.find((r) => p.findings.some((f) => f.id === r.findingId)) ?? null)?.label ?? 'not made yet'}.`),
    `\nNot tested: ${NOT_TESTED.join(' ')}`, `Details: ${origin()}`,
  ].join('\n');
}
