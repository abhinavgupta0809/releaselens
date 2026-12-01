// Test data only: hand-built pairs shaped like real runner output.
import {
  FailureReasonSchema, type ComparisonStatus, type ExecutionAttempt, type FailureReason, type ProfilePair, type Step,
  type StepObservation,
} from '@releaselens/contracts';
import { describe, expect, test } from 'vitest';
import {
  checkState, countChecks, translatePair, translateStep, verdictHeadline,
} from '../src/plain-english';

const STEPS = ['open', 'name', 'submit', 'success'] as const;
const TYPES: Record<string, string> = { open: 'navigate', name: 'enterText', submit: 'activate', success: 'assertVisible' };
const FLOW: Record<string, Step> = {
  open: { id: 'open', type: 'navigate', path: '/products' },
  name: { id: 'name', type: 'enterText', target: { by: 'label', text: 'Full name', exact: true }, valueRef: 'fixture.fullName' },
  submit: { id: 'submit', type: 'activate', target: { by: 'role', role: 'button', name: 'Place order', exact: true } },
  success: { id: 'success', type: 'assertVisible', target: { by: 'role', role: 'heading', name: 'Order confirmed', exact: true } },
};

// Messages copied from the runner's templates (packages/runner/src/execute.ts).
const MESSAGE: Record<FailureReason, string> = {
  target_disabled: 'Found 1 button "Place order"; it stayed disabled for 8000 ms.',
  target_hidden: 'button "Place order" exists in the page (1 hidden match) but was not visible within 8000 ms.',
  target_missing: 'No button "Place order" was found within 8000 ms.',
  target_ambiguous: '2 elements matched button "Place order"; the flow requires exactly one.',
  action_timeout: 'Found 1 visible, enabled button "Place order", but the action did not complete within 8000 ms.',
  assertion_timeout: 'heading "Order confirmed" did not become visible within 8000 ms.',
  navigation_error: 'net::ERR_CONNECTION_REFUSED at http://127.0.0.1:4102/products',
  browser_error: 'Target page, context or browser has been closed',
  cancelled: 'Run cancelled',
  // Shapes from the keyboard executor's templates (packages/runner/src/execute.ts).
  not_keyboard_reachable: 'Found 1 visible, enabled button "Place order", but it never received focus from Tab; focus cycled back to its first stop.',
  not_keyboard_activatable: 'button "Place order" received focus, but pressing Enter had no observable effect.',
  unsupported_action: 'This step has no defined keyboard action.',
  target_covered: 'Found 1 visible, enabled button "Place order", but another element covered it for 8000 ms, so a press could not reach it.',
  repeated_submission: 'Pressed button "Place order" twice quickly; the browser sent POST /orders 2 times.',
  pointer_not_cancellable: 'Pressed button "Place order", slid the pointer 40 px off it and released there; the page still navigated, so the press could not be cancelled.',
};
const OUTCOME: Record<FailureReason, ExecutionAttempt['outcome']> = {
  target_disabled: 'blocked', target_hidden: 'blocked', action_timeout: 'blocked', assertion_timeout: 'blocked',
  target_missing: 'inconclusive', target_ambiguous: 'inconclusive', navigation_error: 'inconclusive', browser_error: 'inconclusive', cancelled: 'inconclusive',
  not_keyboard_reachable: 'blocked', not_keyboard_activatable: 'blocked', unsupported_action: 'inconclusive',
  pointer_not_cancellable: 'blocked', target_covered: 'blocked', repeated_submission: 'blocked',
};

const steps = (failAt: string | null, reason: FailureReason): StepObservation[] => {
  const failIndex = failAt ? STEPS.indexOf(failAt as (typeof STEPS)[number]) : -1;
  return STEPS.map((stepId, i) => ({
    stepId, stepType: TYPES[stepId]!, startedAt: null, durationMs: 5, url: null, artifactIds: [],
    status: failIndex === -1 || i < failIndex ? 'passed' : i === failIndex ? 'failed' : 'not_executed',
    failure: i === failIndex ? { reason, message: MESSAGE[reason] } : null,
    targetFacts: i === failIndex && reason === 'target_ambiguous' ? { matchCount: 2, hiddenMatchCount: 0, visible: null, enabled: null, boundingBox: null } : null,
  }));
};

const attempt = (side: 'baseline' | 'candidate', failAt: string | null, reason: FailureReason = 'target_disabled'): ExecutionAttempt => {
  const infra = ['navigation_error', 'browser_error'].includes(reason) && failAt;
  return {
    id: `att_${side}`, side, buildId: side === 'baseline' ? 'baseline' : 'cand-02', origin: 'http://127.0.0.1', outcome: failAt ? OUTCOME[reason] : 'completed',
    status: infra ? 'infrastructure_error' : failAt && reason === 'cancelled' ? 'cancelled' : 'finished',
    startedAt: 't', finishedAt: 't', fixtureSessionId: 's', observedBuildBefore: 'x', observedBuildAfter: 'x', measurements: null,
    steps: steps(failAt, reason), error: infra ? { code: reason, message: MESSAGE[reason] } : null,
  };
};

const pair = (over: Partial<ProfilePair>): ProfilePair => ({
  profileId: 'standard', verification: 'verified', label: 'Standard pointer · 1280×960 viewport · 100% zoom',
  baseline: attempt('baseline', null), candidate: attempt('candidate', 'submit'), comparison: 'observed_regression', comparisonNote: null, ...over,
});
const opts = { flowSteps: FLOW, task: 'Buy one item using the prepared test account' };

describe('every failure reason gets a PM headline, an impact, and the verbatim error', () => {
  // unsupported_action is never a failure; it has its own test below ("Not supported, never failed or passed").
  const expected: Record<Exclude<FailureReason, 'unsupported_action'>, RegExp> = {
    target_disabled: /On the new version, the "Place order" button was on the page but stayed switched off \(disabled\) and couldn't be clicked, so the test stopped at step 3 of 4/,
    target_hidden: /the "Place order" button was in the page but not visible on screen and couldn't be clicked/,
    target_missing: /the "Place order" button couldn't be found, so the test stopped at step 3 of 4/,
    target_ambiguous: /2 elements matched the "Place order" button, so the test couldn't tell which one to use/,
    action_timeout: /the "Place order" button was visible and enabled, but clicking it didn't finish in time/,
    assertion_timeout: /the "Place order" button never appeared/,
    navigation_error: /the page couldn't be loaded/,
    browser_error: /the test browser hit an error/,
    cancelled: /the run was cancelled during this step/,
    not_keyboard_reachable: /Someone using only a keyboard can.t reach the "Place order" button on the new version: pressing Tab never landed on it/,
    not_keyboard_activatable: /the "Place order" button could be reached with Tab, but pressing Enter or Space did nothing/,
    target_covered: /the "Place order" button was on the page, but something else covered it and took the press/,
    repeated_submission: /pressing the "Place order" button twice quickly sent the same request several times/,
    pointer_not_cancellable: /Someone who presses the "Place order" button by mistake, for example because of a hand tremor, can.t cancel it on the new version: it still acted, even though the pointer slid off it before release/,
  };

  test.each(FailureReasonSchema.options.filter((r) => r !== 'unsupported_action'))('%s', (reason) => {
    const p = pair({ candidate: attempt('candidate', 'submit', reason) });
    const t = translateStep(p, 'submit', opts);
    expect(t.headline).toMatch(expected[reason]);
    expect(t.headline).toContain('On the old version, the same step worked.');
    expect(t.stepNumber).toBe(3);
    expect(t.totalSteps).toBe(4);
    expect(t.userImpact.length).toBeGreaterThan(20);
    const cand = t.technical.find((r) => r.side === 'candidate')!;
    expect(cand.message).toBe(MESSAGE[reason]);
    expect(cand.reason).toBe(reason);
    expect(`${t.headline} ${t.userImpact}`).not.toMatch(/safe|caused by|because the code/i);
  });

  test('pointer_not_cancellable: the impact names WCAG 2.5.2, says what the old version did, and claims no study with tremor users', () => {
    const t = translateStep(pair({ profileId: 'pointer_cancel', candidate: attempt('candidate', 'submit', 'pointer_not_cancellable') }), 'submit', opts);
    expect(t.userImpact).toMatch(/a mis-press at step 3 still went through.*\(WCAG 2\.5\.2\)/);
    expect(t.userImpact).toContain('On the old version, sliding off cancelled it.');
    expect(t.userImpact).toContain('not a study with people who have tremors');
    expect(t.technical.find((r) => r.side === 'candidate')).toHaveProperty('pointerCancellation');
  });

  test('pointer_not_cancellable: the headline names only the phase the probe saw', () => {
    const withPhase = (actedOn: 'press' | 'release_outside') => {
      const cand = attempt('candidate', 'submit', 'pointer_not_cancellable');
      const s = cand.steps.find((x) => x.stepId === 'submit')!;
      Object.assign(s, { pointerCancellation: { pressedAt: { x: 1, y: 1 }, releasedAt: { x: 41, y: 1 }, effect: 'navigation', actedOn } });
      return translateStep(pair({ profileId: 'pointer_cancel', candidate: cand }), 'submit', opts).headline;
    };
    expect(withPhase('press')).toMatch(/it acted as soon as it was pressed, before the pointer was released/);
    expect(withPhase('release_outside')).toMatch(/it acted when the pointer was released, even though it had slid off the control first/);
  });

  test('blocking reasons say the task could not be finished in this test, and ask for a manual try', () => {
    const t = translateStep(pair({}), 'submit', opts);
    expect(t.userImpact).toContain('couldn\'t finish "buy one item using the prepared test account"');
    expect(t.userImpact).toContain('On the old version they could.');
    expect(t.userImpact).toContain('automated browser');
  });

  test('missing or ambiguous targets are not presented as confirmed user impact', () => {
    for (const reason of ['target_missing', 'target_ambiguous'] as const) {
      const t = translateStep(pair({ candidate: attempt('candidate', 'submit', reason), comparison: 'inconclusive', comparisonNote: 'flow_compatibility' }), 'submit', opts);
      expect(t.userImpact).toMatch(/real problem for users or a test that needs updating/);
      expect(t.userImpact).not.toMatch(/couldn't finish/);
      expect(t.state).toBe('needs_look');
    }
  });

  test('infrastructure failures say the check has no result', () => {
    for (const reason of ['navigation_error', 'browser_error', 'cancelled'] as const) {
      const t = translateStep(pair({ candidate: attempt('candidate', 'open', reason), comparison: 'inconclusive', comparisonNote: 'infrastructure' }), 'open', opts);
      expect(t.userImpact).toMatch(/says nothing about users yet/);
      expect(t.state).toBe('couldnt_run');
    }
  });

  test('typing steps say "typed into"', () => {
    const t = translateStep(pair({ candidate: attempt('candidate', 'name', 'target_disabled') }), 'name', opts);
    expect(t.headline).toContain('the "Full name" field was on the page but stayed switched off (disabled) and couldn\'t be typed into');
    expect(t.headline).toContain('fill in the "Full name" field');
  });

  test('without the flow definition, the element name comes from the recorded message', () => {
    const t = translateStep(pair({}), 'submit');
    expect(t.headline).toContain('the "Place order" button was on the page');
    expect(t.userImpact).toContain("couldn't finish the task");
  });
});

describe('the old version side', () => {
  test('failed the same way: already broken', () => {
    const p = pair({ baseline: attempt('baseline', 'submit'), comparison: 'preexisting_failure' });
    const t = translatePair(p, opts)!;
    expect(t.state).toBe('already_broken');
    expect(t.headline).toContain('The old version failed at the same step, the same way.');
    expect(t.userImpact).not.toContain('On the old version they could.');
  });

  test('failed for a different reason', () => {
    const p = pair({ baseline: attempt('baseline', 'submit', 'target_hidden'), comparison: 'preexisting_failure' });
    expect(translateStep(p, 'submit', opts).headline).toContain('this step failed too, for a different reason');
  });

  test('old-version-only failure reads as the new version doing better', () => {
    const p = pair({ baseline: attempt('baseline', 'submit'), candidate: attempt('candidate', null), comparison: 'improvement' });
    const t = translateStep(p, 'submit', opts);
    expect(t.headline).toMatch(/^On the old version, the "Place order" button was on the page/);
    expect(t.headline).toContain('On the new version, the same step worked.');
    expect(translatePair(p, opts)).toBeNull();
  });

  test('no baseline attempt', () => {
    const t = translateStep(pair({ baseline: null, comparison: null }), 'submit', opts);
    expect(t.headline).toContain("The old version wasn't run for this check");
  });
});

describe('unexecuted and unsupported are never passed', () => {
  test('a step after the failure is not executed, neither passed nor failed', () => {
    const t = translateStep(pair({}), 'success', opts);
    expect(t.headline).toBe('On the new version, step 4 of 4 (check that the "Order confirmed" heading appears) wasn\'t run because an earlier step stopped the test. It hasn\'t passed or failed.');
    expect(t.userImpact).toMatch(/^Unknown/);
    expect(t.headline).not.toMatch(/\bpassed\b(?! or failed)/);
  });

  test('unsupported profile', () => {
    const p = pair({ profileId: 'zoom400', verification: 'unsupported', label: 'Native 400% browser zoom — not verified; not executed', baseline: null, candidate: null, comparison: null });
    const t = translatePair(p, opts)!;
    expect(t.state).toBe('not_supported');
    expect(t.headline).toContain("wasn't run under browser zoom at 400%");
    expect(t.userImpact).toMatch(/^Unknown/);
  });

  test('a profile id the translator does not know falls back to its label', () => {
    const p = { ...pair({}), profileId: 'keyboard' as never, label: 'Keyboard only' };
    expect(translateStep(p, 'submit', opts).userImpact).toContain('someone using only a keyboard');
    const unknown = { ...pair({}), profileId: 'future' as never, label: 'Future profile' };
    expect(translateStep(unknown, 'submit', opts).userImpact).toContain('the setup "Future profile"');
  });

  test('a run that finished without executing a pair is "couldn\'t run", not passed', () => {
    const p = pair({ baseline: null, candidate: null, comparison: null });
    expect(checkState(p)).toBe('couldnt_run');
    expect(checkState(p, true)).toBe('running');
    expect(translatePair(p, opts)!.headline).toContain('neither version was run');
  });

  test('an attempt that errored before any step failed', () => {
    const cand = { ...attempt('candidate', null), outcome: 'inconclusive' as const, status: 'infrastructure_error' as const, error: { code: 'browser_error', message: 'boom' },
      steps: attempt('candidate', null).steps.map((s) => ({ ...s, status: 'not_executed' as const })) };
    const t = translatePair(pair({ candidate: cand, comparison: 'inconclusive', comparisonNote: 'infrastructure' }), opts)!;
    expect(t.state).toBe('couldnt_run');
    expect(t.technical[0]!.attemptError).toEqual({ code: 'browser_error', message: 'boom' });
  });

  test('deployment changed mid-run', () => {
    const p = pair({ candidate: attempt('candidate', null), comparison: 'inconclusive', comparisonNote: 'deployment_changed' });
    expect(translatePair(p, opts)!.headline).toContain('changed while this check was running');
  });
});

describe('check states and the verdict line', () => {
  const states: [ComparisonStatus | null, string | null, string][] = [
    ['no_detected_regression', null, 'passed'],
    ['improvement', null, 'passed'],
    ['observed_regression', null, 'new_problem'],
    ['preexisting_failure', null, 'already_broken'],
    ['suspected_regression', null, 'needs_look'],
    ['inconclusive', 'flow_compatibility', 'needs_look'],
    ['inconclusive', 'unclassified', 'needs_look'],
    ['inconclusive', 'deployment_changed', 'needs_look'],
    ['inconclusive', 'infrastructure', 'couldnt_run'],
  ];
  test.each(states)('%s (%s) → %s', (comparison, note, state) => {
    expect(checkState(pair({ comparison, comparisonNote: note }))).toBe(state);
  });

  test('counts only, never a release claim', () => {
    const counts = countChecks([
      pair({}),
      pair({ comparison: 'preexisting_failure' }),
      pair({ comparison: 'inconclusive', comparisonNote: 'flow_compatibility' }),
    ]);
    expect(verdictHeadline(counts)).toBe('2 of 3 checks failed on the new version · 1 needs a look');
  });

  test('all passed still names what was not tested', () => {
    const counts = countChecks([
      pair({ candidate: attempt('candidate', null), comparison: 'no_detected_regression' }),
      pair({ profileId: 'zoom400', verification: 'unsupported', baseline: null, candidate: null, comparison: null }),
    ]);
    expect(verdictHeadline(counts)).toBe('0 of 2 checks failed on the new version · 1 not supported');
    expect(verdictHeadline(counts)).not.toMatch(/safe|ready|ship/i);
  });
});

describe('keyboard profile (values from the keyboard branch, keyed by string until merge)', () => {
  const kbPair = (reason: string, extra: Record<string, unknown> = {}, over: Partial<ProfilePair> = {}): ProfilePair => {
    const cand = attempt('candidate', 'submit');
    const step = cand.steps.find((s) => s.stepId === 'submit')!;
    Object.assign(step, { failure: { reason, message: `raw ${reason} message` }, ...extra });
    return pair({ profileId: 'keyboard' as never, label: 'Keyboard only', candidate: cand, ...over });
  };

  test('not_keyboard_reachable: keyboard headline, Tab stops from evidence, verbatim record', () => {
    const focusSequence = [{ role: 'link', name: 'View cart' }, { role: 'textbox', name: 'Address' }, { role: 'button', name: 'Review order' }];
    const t = translateStep(kbPair('not_keyboard_reachable', { keyboard: { focusSequence, activationKey: null, activationEffect: null } }), 'submit', opts);
    expect(t.headline).toBe(
      'Someone using only a keyboard can\'t reach the "Place order" button on the new version: pressing Tab never landed on it. ' +
        'The test stopped at step 3 of 4 (use the "Place order" button). On the old version, the same step worked.',
    );
    expect(t.evidenceNote).toBe('Tab went through: link "View cart" → textbox "Address" → button "Review order" (3 stops). "Place order" was not one of the stops.');
    expect(t.userImpact).toContain('someone using only a keyboard couldn\'t get past step 3');
    expect(t.technical[0]!.keyboard).toEqual({ focusSequence, activationKey: null, activationEffect: null });
    expect(t.state).toBe('new_problem');
  });

  test('a long focus sequence is shortened, and absence is not claimed when the name is present', () => {
    const focusSequence = Array.from({ length: 10 }, (_, i) => ({ role: 'link', name: i === 9 ? 'Place order' : `L${i}` }));
    const t = translateStep(kbPair('not_keyboard_reachable', { keyboard: { focusSequence } }), 'submit', opts);
    expect(t.evidenceNote).toMatch(/→ … \(10 stops in all\)\.$/);
  });

  test('not_keyboard_activatable names the key from the evidence', () => {
    const t = translateStep(kbPair('not_keyboard_activatable', { keyboard: { activationKey: 'Enter', activationEffect: 'none' } }), 'submit', opts);
    expect(t.headline).toContain('the "Place order" button could be reached with Tab, but pressing Enter did nothing, so the test stopped at step 3 of 4');
    const fallback = translateStep(kbPair('not_keyboard_activatable'), 'submit', opts);
    expect(fallback.headline).toContain('pressing Enter or Space did nothing');
  });

  test('unsupported_action is Not supported, never failed or passed', () => {
    const cand = attempt('candidate', null);
    cand.status = 'unsupported' as never;
    cand.outcome = 'inconclusive';
    cand.steps = cand.steps.map((s, i) => (i >= 1 ? { ...s, status: 'not_executed', failure: i === 1 ? { reason: 'unsupported_action' as never, message: 'raw' } : null } : s));
    const p = pair({ profileId: 'keyboard' as never, label: 'Keyboard only', candidate: cand, comparison: 'inconclusive', comparisonNote: 'flow_compatibility' });
    expect(checkState(p)).toBe('not_supported');
    const t = translatePair(p, opts)!;
    expect(t.state).toBe('not_supported');
    expect(t.stepId).toBe('name');
    expect(t.headline).toBe('Step 2 of 4 (fill in the "Full name" field) wasn\'t run using only a keyboard: ReleaseLens can\'t do this kind of step that way yet, so it\'s marked not supported rather than passed or failed.');
    expect(t.headline.replace('rather than passed or failed', '')).not.toMatch(/failed|passed/);
    expect(verdictHeadline(countChecks([p]))).toBe('0 of 1 check failed on the new version · 1 not supported');
  });

  test('targetSize is carried as evidence and never makes a passing step fail', () => {
    const cand = attempt('candidate', null);
    Object.assign(cand.steps[2]!, { targetSize: { width: 18, height: 18, meetsMinimum: false } });
    const p = pair({ candidate: cand, comparison: 'no_detected_regression' });
    expect(checkState(p)).toBe('passed');
    expect(translatePair(p, opts)).toBeNull();
    expect(translateStep(p, 'submit', opts).technical.find((r) => r.side === 'candidate')!.targetSize).toEqual({ width: 18, height: 18, meetsMinimum: false });
  });
});
