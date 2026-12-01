// The measurements behind one check, side by side. Every value is read from the run record.
import { describeStepPlainly, focusStepId } from '@releaselens/analysis/plain-english';
import type { ExecutionAttempt, FailureReason, ProfileId, ProfilePair, Run, StepObservation } from '@releaselens/contracts';
import { flowStepsById, isActive, stepOrder } from './labels';
import { codeDiff, findRelease } from './prototypes';

export type Fact = { what: string; old: string; next: string; differs: boolean };
const secs = (ms: number | null | undefined) => (ms === null || ms === undefined ? 'Not recorded' : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);
const done = (a: ExecutionAttempt) => a.steps.filter((s) => s.status === 'passed').length;
const pathOf = (url: string | null) => { try { return url ? new URL(url).pathname : 'Not recorded'; } catch { return 'Not recorded'; } };

function controlState(s: StepObservation | undefined): string {
  if (!s || s.status === 'not_executed') return 'Not reached';
  const f = s.targetFacts;
  if (s.failure?.reason === 'target_hidden') return `In the page, but not visible (${f?.hiddenMatchCount ?? 1} hidden, ${f?.matchCount ?? 0} visible)`;
  if (s.failure?.reason === 'target_missing') return 'Not found under that name';
  if (s.failure?.reason === 'target_covered') return 'On the page, under something else';
  if (s.failure?.reason === 'target_disabled') return 'Visible, switched off';
  if (f && f.visible) return f.enabled === false ? 'Visible, switched off' : 'Visible';
  return s.targetBox || s.status === 'passed' ? 'Visible and used' : 'See the recorded message';
}
const size = (s: StepObservation | undefined) => {
  const b = s?.targetBox ?? s?.targetFacts?.boundingBox ?? null;
  return b ? `${Math.round(b.width)} × ${Math.round(b.height)} px, at ${Math.round(b.x)}, ${Math.round(b.y)}` : 'Nothing to measure';
};
const tabs = (s: StepObservation | undefined) => (s?.keyboard ? (s.keyboard.reachedTarget ? `Reached after ${s.keyboard.focusSequence.length} presses` : `Never reached (${s.keyboard.focusSequence.length} presses, then ${s.keyboard.stoppedBy === 'cycle' ? 'Tab went round again' : 'stopped trying'})`) : 'Not recorded');
const EFFECT = { navigation: 'The page moved on', content_change: 'The page changed', state_change: 'The control changed', none: 'Nothing happened' };

export function factsOf(run: Run, pair: ProfilePair): Fact[] {
  const { baseline: o, candidate: n } = pair;
  if (!o || !n) return [];
  const id = focusStepId(pair) ?? o.steps.filter((s) => s.stepType === 'activate').at(-1)?.stepId;
  const [a, b] = [o, n].map((x) => x.steps.find((s) => s.stepId === id));
  const row = (what: string, old: string, next: string): Fact => ({ what, old, next, differs: old !== next });
  const m = (x: ExecutionAttempt) => (x.measurements ? `${x.measurements.innerWidth} × ${x.measurements.innerHeight} px${x.measurements.zoom ? ` (browser zoom read back as ${Math.round(x.measurements.zoom.reported * 100)}%)` : ''}` : 'Not recorded');
  return [
    row('Steps finished', `${done(o)} of ${o.steps.length}`, `${done(n)} of ${n.steps.length}`),
    row('The control', controlState(a), controlState(b)),
    row('Its size and place', size(a), size(b)),
    ...(a?.keyboard || b?.keyboard ? [row('Tab key', tabs(a), tabs(b))] : []),
    ...(a?.keyboard?.activationEffect || b?.keyboard?.activationEffect ? [row('After the key press', a?.keyboard?.activationEffect ? EFFECT[a.keyboard.activationEffect] : 'No key pressed', b?.keyboard?.activationEffect ? EFFECT[b.keyboard.activationEffect] : 'No key pressed')] : []),
    ...(a?.doublePress || b?.doublePress ? [row('Requests sent by two presses', String(a?.doublePress?.sent ?? 'Not recorded'), String(b?.doublePress?.sent ?? 'Not recorded'))] : []),
    ...(a?.pointerCancellation || b?.pointerCancellation ? [row('After pressing and sliding off', a?.pointerCancellation ? EFFECT[a.pointerCancellation.effect] : 'Not recorded', b?.pointerCancellation ? EFFECT[b.pointerCancellation.effect] : 'Not recorded')] : []),
    row('Time spent on that step', secs(a?.durationMs), secs(b?.durationMs)),
    row('Page', pathOf(a?.url ?? null), pathOf(b?.url ?? null)),
    row('Window', m(o), m(n)),
  ];
}

export type StepRow = { id: string; n: number; words: string; old: StepObservation | undefined; next: StepObservation | undefined };
export function stepRows(run: Run, pair: ProfilePair): StepRow[] {
  const steps = flowStepsById(run);
  return stepOrder(run).map((id, i) => ({ id, n: i + 1, words: describeStepPlainly('', steps[id]), old: pair.baseline?.steps.find((s) => s.stepId === id), next: pair.candidate?.steps.find((s) => s.stepId === id) }));
}
export const stepState = (s: StepObservation | undefined) => (!s || s.status === 'not_executed' ? 'Not reached' : s.status === 'passed' ? secs(s.durationMs) : `Stopped after ${secs(s.durationMs)}`);

/** The public guideline this kind of failure relates to. A pointer for the reader, not a conformance finding. */
export const GUIDELINE: Partial<Record<ProfileId, { id: string; name: string; url: string }>> = {
  keyboard: { id: 'WCAG 2.1.1', name: 'Keyboard', url: 'https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html' },
  zoom300: { id: 'WCAG 1.4.10', name: 'Reflow', url: 'https://www.w3.org/WAI/WCAG22/Understanding/reflow.html' },
  zoom400: { id: 'WCAG 1.4.10', name: 'Reflow', url: 'https://www.w3.org/WAI/WCAG22/Understanding/reflow.html' },
  pointer_cancel: { id: 'WCAG 2.5.2', name: 'Pointer Cancellation', url: 'https://www.w3.org/WAI/WCAG22/Understanding/pointer-cancellation.html' },
};

// How our own demo apps mark the control a step uses. Other apps show no lines.
const MARKUP: Record<string, RegExp> = { submit: /\bplace-order\b/, slot: /\bslot\b/ };
/** Changed lines that name the control. A place to look; nothing here shows they caused it. */
export function linesNaming(run: Run, stepId: string): { where: string; kind: 'added' | 'removed'; text: string }[] | null {
  const release = run.request.target === 'custom' ? null : findRelease(run.request.candidateBuild);
  const d = release && codeDiff(release.build.id);
  const re = MARKUP[stepId];
  if (!d || !re) return null;
  const pick = (where: string, lines: { kind: 'added' | 'removed'; text: string }[]) => lines.filter((l) => re.test(l.text)).map((l) => ({ where, ...l }));
  return [...pick('HTML', d.html.lines), ...pick('CSS', d.css.lines)].sort((x, y) => x.text.length - y.text.length).slice(0, 4);
}

export type Repeat = { runs: number; agree: number; differing: { profileId: ProfileId; same: number; of: number }[] };
/** How earlier runs of the same release and test compare with this one. Recorded samples don't count as a repeat. */
export function repeatsOf(run: Run, others: Run[]): Repeat {
  if (run.request.target === 'custom') return { runs: 0, agree: 0, differing: [] };
  const { candidateBuild, flowHash } = run.request;
  const same = others.filter((r) => r.id !== run.id && r.source === 'live' && !isActive(r) && r.status !== 'cancelled' && r.request.target !== 'custom' && r.request.candidateBuild === candidateBuild && r.request.flowHash === flowHash);
  const shared = same.map((r) => run.pairs.flatMap((p) => { const q = r.pairs.find((x) => x.profileId === p.profileId); return q?.comparison && p.comparison ? [{ id: p.profileId, same: q.comparison === p.comparison }] : []; })).filter((x) => x.length > 0);
  const ids = [...new Set(shared.flat().map((x) => x.id))];
  return {
    runs: shared.length, agree: shared.filter((x) => x.every((y) => y.same)).length,
    differing: ids.map((id) => { const mine = shared.flat().filter((x) => x.id === id); return { profileId: id, same: mine.filter((x) => x.same).length, of: mine.length }; }).filter((x) => x.same < x.of),
  };
}
