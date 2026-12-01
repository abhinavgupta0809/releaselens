// Turns one executed pair into side-by-side frames. Pure: it only arranges
// stored screenshots and recorded facts, and never invents or borrows a frame.
import { describeStepPlainly } from '@releaselens/analysis/plain-english';
import type { CaptureStage, ExecutionAttempt, ProfilePair, Run, Side, Step, StepObservation } from '@releaselens/contracts';
import { flowStepsById } from './labels';

export type Mark =
  | { kind: 'box'; x: number; y: number; width: number; height: number; tone: 'tap' | 'ghost' | 'stop'; label: string }
  | { kind: 'path'; from: { x: number; y: number }; to: { x: number; y: number } };

export type ReplayCell = {
  artifactId: string | null;
  width: number;
  height: number;
  status: StepObservation['status'];
  caption: string | null;
  mark: Mark | null;
};

export type ReplayFrame = {
  stepId: string;
  /** 1-based position in the flow. */
  step: number;
  total: number;
  title: string;
  phase: 'step' | 'probe';
  baseline: ReplayCell;
  candidate: ReplayCell;
};

export type TabStop = { label: string; isTarget: boolean };
export type ReplayData = {
  frames: ReplayFrame[];
  /** Where the versions first differ, or null when every step ran on both. */
  stop: { stepId: string; step: number; total: number } | null;
  tabStops: { baseline: TabStop[]; candidate: TabStop[] } | null;
};

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const stops = (s: StepObservation | undefined): TabStop[] =>
  (s?.keyboard?.focusSequence ?? []).map((f) => ({ label: f.name || (f.hasFocus ? f.role ?? '(unnamed)' : '(nothing)'), isTarget: f.isTarget }));

/** What the test did at a control, in the words of the person it stands for. */
const actionWord = (profileId: string, step: Step | undefined) =>
  step?.type === 'enterText' ? 'Types here'
    : profileId === 'keyboard' ? 'Tab here, then Enter'
      : profileId === 'small_screen' || profileId === 'reflow320' ? 'Taps here' : 'Clicks here';

const STOP_LABEL: Partial<Record<string, string>> = {
  target_disabled: 'Switched off: can’t be pressed',
  not_keyboard_reachable: 'Tab never gets here',
  not_keyboard_activatable: 'Enter does nothing here',
  target_hidden: 'Missing here',
  target_covered: 'Covered: can’t be pressed',
  repeated_submission: 'Pressed twice: sent twice',
};

export function buildReplay(run: Run, pair: ProfilePair): ReplayData {
  const { baseline, candidate } = pair;
  if (!baseline || !candidate) return { frames: [], stop: null, tabStops: null };
  const flowSteps = flowStepsById(run);
  const total = baseline.steps.length;

  // Recorded positions are page pixels; under browser zoom a screenshot has several of its own pixels for each.
  const scaleOf = (a: ExecutionAttempt) => (a.measurements?.zoom ? a.measurements.screenshotWidth / a.measurements.innerWidth : 1);
  const zoomBy = <T extends { x: number; y: number; width: number; height: number }>(box: T, by: number): T => ({ ...box, x: box.x * by, y: box.y * by, width: box.width * by, height: box.height * by });

  const cell = (attempt: ExecutionAttempt, side: Side, step: StepObservation, stages: CaptureStage[], caption: string | null = null, mark: Mark | null = null): ReplayCell => {
    const mine = run.artifacts.filter((a) => a.side === side && a.stepId === step.stepId && a.profileId === pair.profileId && step.artifactIds.includes(a.id));
    const ref = stages.map((stage) => mine.find((a) => a.stage === stage)).find(Boolean);
    if (mark?.kind === 'box') mark = zoomBy(mark, scaleOf(attempt));
    const inside = (p: { x: number; y: number }) => ref && p.x >= 0 && p.y >= 0 && p.x <= ref.width && p.y <= ref.height;
    const visible = mark && (mark.kind === 'box' ? inside(mark) : inside(mark.from) && inside(mark.to));
    return { artifactId: ref?.id ?? null, width: ref?.width ?? 0, height: ref?.height ?? 0, status: step.status, caption, mark: visible ? mark : null };
  };

  const frames: ReplayFrame[] = [];
  for (const [i, b] of baseline.steps.entries()) {
    const c = candidate.steps.find((s) => s.stepId === b.stepId);
    if (!c) break;
    if (b.status === 'not_executed' && c.status === 'not_executed') break;
    const base = {
      stepId: b.stepId, step: i + 1, total, phase: 'step' as const,
      title: capitalise(describeStepPlainly(b.stepType, flowSteps[b.stepId], c.failure ? c : b)),
    };
    if (b.status === 'passed' && c.status === 'passed') {
      // With a recorded position, show the moment of the action; its result is the next frame. Older runs show the result only.
      const acts = (attempt: ExecutionAttempt, side: Side, step: StepObservation) => {
        const shot = step.stepType === 'activate' ? 'before' : 'after';
        const has = step.targetBox && run.artifacts.some((a) => a.stage === shot && step.artifactIds.includes(a.id));
        return has
          ? cell(attempt, side, step, [shot], null, { kind: 'box', ...step.targetBox!, tone: 'tap', label: actionWord(pair.profileId, flowSteps[step.stepId]) })
          : cell(attempt, side, step, ['after']);
      };
      frames.push({ ...base, baseline: acts(baseline, 'baseline', b), candidate: acts(candidate, 'candidate', c) });
      continue;
    }

    const stop = { stepId: b.stepId, step: i + 1, total };
    const slipped = c.pointerCancellation && b.pointerCancellation;
    const path = (s: StepObservation): Mark => ({ kind: 'path', from: s.pointerCancellation!.pressedAt, to: s.pointerCancellation!.releasedAt });
    const effect = (s: StepObservation) =>
      `Let go outside the button: ${s.pointerCancellation!.effect === 'none' ? 'nothing happened' : 'it went through anyway'}`;
    if (slipped) {
      frames.push({
        ...base, phase: 'probe', title: 'Press the button by mistake, slide off, let go',
        baseline: cell(baseline, 'baseline', b, ['before'], effect(b), path(b)),
        candidate: cell(candidate, 'candidate', c, ['before'], effect(c), path(c)),
      });
      // The baseline's "after" screenshot is from the real click that followed, so it isn't what the slip-off did.
      frames.push({
        ...base, title: 'After letting go outside the button',
        baseline: cell(baseline, 'baseline', b, ['before'], 'Still here: the press was cancelled (screenshot from just before the press)'),
        candidate: cell(candidate, 'candidate', c, ['failure'], 'Already submitted'),
      });
    } else {
      const hasBefore = [b, c].some((s) => run.artifacts.some((a) => a.stage === 'before' && s.artifactIds.includes(a.id)));
      const problem = (s: StepObservation) => (s.failure ? STOP_LABEL[s.failure.reason] ?? 'Stopped here' : null);
      const box = (s: StepObservation): Mark | null => (s.targetFacts?.boundingBox ? { kind: 'box', ...s.targetFacts.boundingBox, tone: 'stop', label: problem(s) ?? 'Stopped here' } : null);
      // Before the step: where it was used, what stopped it, or (when it can't be seen) where the other version has it.
      const before = (s: StepObservation, other: StepObservation): Mark | null => {
        if (s.status === 'passed') return s.targetBox ? { kind: 'box', ...s.targetBox, tone: 'tap', label: actionWord(pair.profileId, flowSteps[s.stepId]) } : null;
        if (s.failure?.reason === 'target_hidden' && other.targetBox) return { kind: 'box', ...other.targetBox, tone: 'ghost', label: 'It’s here on the other version. Missing here.' };
        return s.targetBox ? { kind: 'box', ...s.targetBox, tone: 'stop', label: problem(s) ?? 'Stopped here' } : null;
      };
      const gone = (s: StepObservation) => (s.failure?.reason === 'target_hidden' ? 'The control is not visible on this screen' : null);
      if (hasBefore) frames.push({ ...base, baseline: cell(baseline, 'baseline', b, ['before'], gone(b), before(b, c)), candidate: cell(candidate, 'candidate', c, ['before'], gone(c), before(c, b)) });
      frames.push({
        ...base,
        baseline: cell(baseline, 'baseline', b, b.status === 'failed' ? ['failure'] : ['after', 'before'], gone(b), box(b)),
        candidate: cell(candidate, 'candidate', c, c.status === 'failed' ? ['failure'] : ['after', 'before'], gone(c), box(c)),
      });
    }
    const keyboard = b.keyboard || c.keyboard ? { baseline: stops(b), candidate: stops(c) } : null;
    return { frames, stop, tabStops: keyboard };
  }
  return { frames, stop: null, tabStops: null };
}
