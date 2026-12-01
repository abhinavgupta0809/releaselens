import type {
  CaptureStage, ExecutionStatus, FailureReason, Flow, ProfileId, ProfileMeasurement, Step, StepObservation, Target,
  TargetFacts, TaskOutcome,
} from '@releaselens/contracts';
import type { Browser, BrowserContext, Locator, Page } from 'playwright';
import { isAllowedRequest, originOf } from './egress';
import { pngSize } from './png';
import { activationKeyFor, MAX_TAB_PRESSES, pressAndObserve, roleOf, traverseTo } from './keyboard';
import { doublePress } from './double-press';
import { SLIDE_OFF_PX, slideOffProbe } from './pointer-cancel';
import { captureAccessibilityTree } from './a11y-tree';
import { PROFILES } from './profiles';
import { measureTargetSize } from './target-size';
import { openZoomed, type ZoomedBrowser, type ZoomEvidence } from './zoom';
import { classifyTargetFailure, collectFacts, describeTarget, locatorFor } from './targets';

export type ExecuteOptions = {
  browser: Browser;
  flow: Flow;
  values: Record<string, string>;
  profileId: ProfileId;
  origin: string;
  /** Extra origins this side's page may load from; everything else is aborted. */
  alsoAllow?: string[];
  /** Demo-store fixture session. Custom targets start from a fresh, empty context instead. */
  session: { cookieName: string; sessionId: string } | null;
  capture: (shot: { stepId: string; stage: CaptureStage; png: Buffer }) => Promise<string>;
  signal: AbortSignal;
  timeouts?: Partial<{ navigationMs: number; actionMs: number; executionMs: number }>;
};

export type ExecutionResult = {
  status: ExecutionStatus;
  outcome: TaskOutcome;
  steps: StepObservation[];
  measurements: ProfileMeasurement | null;
  error: { code: string; message: string } | null;
  blockedOrigins: string[];
};

const DEFAULT_TIMEOUTS = { navigationMs: 30_000, actionMs: 8_000, executionMs: 120_000 };

// How a failure reason maps onto runner status and task outcome
// (plan Task 3). Target problems are observations about the app; locator
// mismatches are flow-compatibility problems; navigation/browser errors are
// infrastructure.
const RESULT_FOR: Record<FailureReason, { status: ExecutionStatus; outcome: TaskOutcome }> = {
  target_disabled: { status: 'finished', outcome: 'blocked' },
  target_hidden: { status: 'finished', outcome: 'blocked' },
  action_timeout: { status: 'finished', outcome: 'blocked' },
  assertion_timeout: { status: 'finished', outcome: 'blocked' },
  target_missing: { status: 'finished', outcome: 'inconclusive' },
  target_ambiguous: { status: 'finished', outcome: 'inconclusive' },
  navigation_error: { status: 'infrastructure_error', outcome: 'inconclusive' },
  browser_error: { status: 'infrastructure_error', outcome: 'inconclusive' },
  cancelled: { status: 'cancelled', outcome: 'inconclusive' },
  // Keyboard observations about the app: a user relying on the keyboard is blocked.
  not_keyboard_reachable: { status: 'finished', outcome: 'blocked' },
  not_keyboard_activatable: { status: 'finished', outcome: 'blocked' },
  // The flow asked for something the keyboard profile has no defined semantics for.
  unsupported_action: { status: 'unsupported', outcome: 'inconclusive' },
  // Decision 0009: the profile's task (a mis-press is cancelled, then a real click completes the step)
  // could not be carried out, because the press already acted. Recorded as blocked so the old-vs-new
  // comparison reports it; the report's wording says the action happened, not that the user was stopped.
  pointer_not_cancellable: { status: 'finished', outcome: 'blocked' },
  target_covered: { status: 'finished', outcome: 'blocked' },
  // Decision 0017: the profile's task (two quick presses count once) was not met. Recorded like the slip-off.
  repeated_submission: { status: 'finished', outcome: 'blocked' },
};

class StepFailure extends Error {
  constructor(readonly reason: FailureReason, message: string, readonly facts: TargetFacts | null = null) {
    super(message);
  }
}

const firstLine = (err: unknown) => String(err instanceof Error ? err.message : err).split('\n')[0]!;

function targetMessage(reason: FailureReason, target: Target, facts: TargetFacts, ms: number): string {
  const what = describeTarget(target);
  switch (reason) {
    case 'target_disabled':
      return `Found 1 ${what}; it stayed disabled for ${ms} ms.`;
    case 'target_hidden':
      return `${what} exists in the page (${facts.hiddenMatchCount} hidden match) but was not visible within ${ms} ms.`;
    case 'target_missing':
      return `No ${what} was found within ${ms} ms.`;
    case 'target_covered':
      return `Found 1 visible, enabled ${what}, but another element covered it for ${ms} ms, so a press could not reach it.`;
    case 'target_ambiguous':
      return `${facts.matchCount} elements matched ${what}; the flow requires exactly one.`;
    default:
      return `Found 1 visible, enabled ${what}, but the action did not complete within ${ms} ms.`;
  }
}

export async function executeFlow(opts: ExecuteOptions): Promise<ExecutionResult> {
  const blocked = new Set<string>();
  const result = await executeSteps(opts, blocked);
  return { ...result, blockedOrigins: [...blocked].sort() };
}

async function executeSteps(opts: ExecuteOptions, blocked: Set<string>): Promise<Omit<ExecutionResult, 'blockedOrigins'>> {
  const t ={ ...DEFAULT_TIMEOUTS, ...opts.timeouts };
  const steps: StepObservation[] = opts.flow.steps.map((s) => ({
    stepId: s.id, stepType: s.type, status: 'not_executed', startedAt: null, durationMs: null, url: null,
    failure: null, targetFacts: null, artifactIds: [],
  }));
  if (opts.signal.aborted) return { status: 'cancelled', outcome: 'not_executed', steps, measurements: null, error: null };

  const { zoom: factor, viewport } = PROFILES[opts.profileId];
  let context: BrowserContext | undefined;
  let zoomed: ZoomedBrowser | undefined;
  let zoomEvidence: ZoomEvidence | undefined;
  let measurements: ProfileMeasurement | null = null;
  // Closing the context interrupts whatever Playwright call is waiting. It is
  // only safe once setup has finished: closing a context while newPage() is in
  // flight can leave that call pending forever.
  let setupDone = false;
  const onAbort = () => {
    if (setupDone) void context?.close().catch(() => undefined);
  };
  opts.signal.addEventListener('abort', onAbort, { once: true });

  try {
    // Zoom needs its own throwaway browser: the setting belongs to a browser profile, not to a page.
    if (factor) zoomed = await openZoomed(factor);
    context = zoomed?.context ?? (await opts.browser.newContext({ viewport: viewport!, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'UTC' }));
    if (opts.session) {
      await context.addCookies([{ name: opts.session.cookieName, value: opts.session.sessionId, url: opts.origin }]);
    }
    await context.route('**/*', (route) => {
      const url = route.request().url();
      if (isAllowedRequest(url, opts.origin, opts.alsoAllow)) return route.continue();
      blocked.add(originOf(url));
      return route.abort('blockedbyclient');
    });
    const page = zoomed?.page ?? (await context.newPage());
    page.setDefaultTimeout(t.actionMs);
    page.setDefaultNavigationTimeout(t.navigationMs);
    setupDone = true;
    if (opts.signal.aborted) return { status: 'cancelled', outcome: 'not_executed', steps, measurements: null, error: null };
    if (zoomed) zoomEvidence = await zoomed.apply(opts.origin);

    const capture = async (obs: StepObservation, stage: CaptureStage): Promise<Buffer | null> => {
      try {
        const png = zoomed ? await zoomed.screenshot() : await page.screenshot({ timeout: 5_000 });
        obs.artifactIds.push(await opts.capture({ stepId: obs.stepId, stage, png }));
        return png;
      } catch {
        return null; // A missing screenshot is visible as an absent artifact, never a fabricated one.
      }
    };

    const deadline = Date.now() + t.executionMs;
    let failure: StepFailure | null = null;
    const lastPress = opts.flow.steps.filter((s) => s.type === 'activate').at(-1)?.id;

    for (const [i, step] of opts.flow.steps.entries()) {
      const obs = steps[i]!;
      if (opts.signal.aborted) {
        failure = new StepFailure('cancelled', 'The run was cancelled before this step.');
        break;
      }
      const started = Date.now();
      obs.startedAt = new Date(started).toISOString();
      try {
        if (started > deadline) throw new StepFailure('browser_error', `Execution time budget of ${t.executionMs} ms exceeded.`);
        await runStep(page, step, obs, capture, opts.values, opts.origin, t, PROFILES[opts.profileId].input, !!zoomed, step.id === lastPress);
        const drift = await zoomed?.drift();
        if (drift) throw new StepFailure('browser_error', `The browser did not stay at ${factor! * 100}% zoom: the page was ${drift}.`);
        obs.status = 'passed';
        const png = await capture(obs, 'after');
        if (!measurements && step.type === 'navigate' && png) measurements = { ...(await measure(page, png, zoomed?.browserVersion ?? opts.browser.version())), ...(zoomEvidence && { zoom: zoomEvidence }) };
      } catch (err) {
        failure = opts.signal.aborted
          ? new StepFailure('cancelled', 'The run was cancelled during this step.')
          : err instanceof StepFailure ? err : new StepFailure('browser_error', firstLine(err));
        obs.failure = { reason: failure.reason, message: failure.message };
        obs.targetFacts = failure.facts;
        if (failure.reason === 'cancelled' || failure.reason === 'unsupported_action') {
          obs.status = 'not_executed'; // An unexecuted step is never a passed step.
        } else {
          obs.status = 'failed';
          await capture(obs, 'failure');
        }
      } finally {
        obs.durationMs = Date.now() - started;
        obs.url = page.isClosed() ? null : page.url();
      }
      if (failure) break;
    }

    if (!failure) return { status: 'finished', outcome: 'completed', steps, measurements, error: null };
    if (failure.reason === 'cancelled') {
      const ranAny = steps.some((s) => s.status === 'passed');
      return { status: 'cancelled', outcome: ranAny ? 'inconclusive' : 'not_executed', steps, measurements, error: null };
    }
    const { status, outcome } = RESULT_FOR[failure.reason];
    const error = status === 'infrastructure_error' ? { code: failure.reason, message: failure.message } : null;
    return { status, outcome, steps, measurements, error };
  } catch (err) {
    if (opts.signal.aborted) return { status: 'cancelled', outcome: 'not_executed', steps, measurements, error: null };
    return { status: 'infrastructure_error', outcome: 'inconclusive', steps, measurements, error: { code: 'browser_error', message: firstLine(err) } };
  } finally {
    opts.signal.removeEventListener('abort', onAbort);
    await (zoomed ? zoomed.close() : context?.close())?.catch(() => undefined);
  }
}

async function runStep(
  page: Page,
  step: Step,
  obs: StepObservation,
  capture: (obs: StepObservation, stage: CaptureStage) => Promise<Buffer | null>,
  values: Record<string, string>,
  origin: string,
  t: typeof DEFAULT_TIMEOUTS,
  input: 'pointer' | 'keyboard' | 'pointer_cancel' | 'double_press',
  zoomedIn: boolean,
  isLastPress: boolean,
): Promise<void> {
  // Act like a user: wait for the control to be visible, then act on it.
  // No force, no programmatic focus, no healing of locators.
  const actOn = async (target: Target, act: () => Promise<void>) => {
    try {
      await locatorFor(page, target).waitFor({ state: 'visible' });
      obs.targetBox = (await locatorFor(page, target).boundingBox({ timeout: 1_000 }).catch(() => null)) ?? undefined; // for drawing only
      obs.targetSize = await measureTargetSize(page, locatorFor(page, target)); // evidence only (SC 2.5.8)
      await act();
    } catch (err) {
      // A classified observation from inside the action (the pointer-cancellation probe) is kept as is.
      if (err instanceof StepFailure || page.isClosed()) throw err;
      const facts = await collectFacts(page, target).catch(() => null);
      if (!facts) throw new StepFailure('browser_error', firstLine(err));
      const seen = classifyTargetFailure(facts, 'action');
      // Playwright's own account of why a visible, enabled control could not be pressed.
      const reason = seen === 'action_timeout' && /intercepts pointer events/.test(String(err instanceof Error ? err.message : err)) ? 'target_covered' : seen;
      throw new StepFailure(reason, targetMessage(reason, target, facts, t.actionMs), facts);
    }
  };

  // Keyboard profile: wait (read-only) until exactly one visible, enabled target
  // exists, then reach it with Tab/Shift+Tab only. Never focus() or click().
  const reachByKeyboard = async (target: Target, act: (text: string) => Promise<string | null>) => {
    const loc = locatorFor(page, target);
    let facts: TargetFacts | null = null;
    try {
      await loc.waitFor({ state: 'visible' });
      if (!(await waitEnabled(loc, t.actionMs))) {
        facts = await collectFacts(page, target);
        throw new StepFailure('target_disabled', targetMessage('target_disabled', target, facts, t.actionMs), facts);
      }
    } catch (err) {
      if (err instanceof StepFailure || page.isClosed()) throw err;
      facts = await collectFacts(page, target).catch(() => null);
      if (!facts) throw new StepFailure('browser_error', firstLine(err));
      const reason = classifyTargetFailure(facts, 'action');
      throw new StepFailure(reason, targetMessage(reason, target, facts, t.actionMs), facts);
    }
    obs.targetBox = (await loc.boundingBox({ timeout: 1_000 }).catch(() => null)) ?? undefined; // for drawing only
    obs.targetSize = await measureTargetSize(page, loc); // evidence only (SC 2.5.8)
    const what = describeTarget(target);
    const unsupported = await act('check');
    if (unsupported) throw new StepFailure('unsupported_action', unsupported);
    const evidence = await traverseTo(page, loc, MAX_TAB_PRESSES);
    obs.keyboard = evidence;
    if (!evidence.reachedTarget) {
      facts = await collectFacts(page, target).catch(() => null);
      const how = evidence.stoppedBy === 'cycle'
        ? `focus returned to its first stop after ${evidence.focusSequence.length} presses, so the whole tab order was seen`
        : `the ${evidence.maxPresses}-press budget ran out`;
      throw new StepFailure('not_keyboard_reachable', `Found 1 visible, enabled ${what}, but it never received focus from ${evidence.direction === 'forward' ? 'Tab' : 'Shift+Tab'}; ${how}.`, facts);
    }
    const problem = await act('perform');
    if (problem) throw new StepFailure('not_keyboard_activatable', problem, await collectFacts(page, target).catch(() => null));
  };

  switch (step.type) {
    case 'navigate': {
      let response;
      try {
        response = await page.goto(new URL(step.path, origin).toString(), { waitUntil: 'load' });
      } catch (err) {
        throw new StepFailure('navigation_error', `Could not load ${step.path}: ${firstLine(err)}`);
      }
      if (!response || response.status() >= 400) {
        throw new StepFailure('navigation_error', `${step.path} responded with HTTP ${response?.status() ?? 'no response'}.`);
      }
      return;
    }
    case 'activate': {
      if (zoomedIn) await lookFor(page, locatorFor(page, step.target), t.actionMs);
      await capture(obs, 'before');
      if (input === 'keyboard') {
        const loc = locatorFor(page, step.target);
        let key: ReturnType<typeof activationKeyFor> = null;
        await reachByKeyboard(step.target, async (phase) => {
          if (phase === 'check') {
            const role = await roleOf(page, step.target, loc);
            key = activationKeyFor(role);
            return key ? null : `The keyboard profile has no activation key for ${role ? `role "${role}"` : 'an element without a role'} (${describeTarget(step.target)}); the step was not run and no pointer fallback was used.`;
          }
          const effect = await pressAndObserve(page, loc, key!, t.actionMs);
          obs.keyboard = { ...obs.keyboard!, activationKey: key, activationEffect: effect };
          return effect === 'none'
            ? `${describeTarget(step.target)} held focus, but pressing ${key} caused no navigation, DOM change or state change within ${t.actionMs} ms.`
            : null;
        });
      } else if (input === 'pointer_cancel') {
        await actOn(step.target, async () => {
          const loc = locatorFor(page, step.target);
          const probe = await slideOffProbe(page, loc, Math.min(t.actionMs, 1_500));
          if (probe) obs.pointerCancellation = probe;
          if (probe && probe.effect !== 'none') {
            const what = probe.effect === 'navigation' ? 'navigated' : probe.effect === 'state_change' ? 'changed its checked state' : 'changed its content';
            const when = probe.actedOn === 'press'
              ? `the page ${what} before the button was released`
              : `the page ${what} when the button was released there`;
            throw new StepFailure(
              'pointer_not_cancellable',
              `Pressed ${describeTarget(step.target)} and slid the pointer ${SLIDE_OFF_PX} px off it; ${when}, so the press could not be cancelled.`,
            );
          }
          // The press was cancelled (or no release point fitted on screen): now a normal click, as in the standard profile.
          await loc.click();
        });
      } else if (input === 'double_press' && isLastPress) {
        await actOn(step.target, async () => {
          const probe = await doublePress(page, locatorFor(page, step.target));
          obs.doublePress = probe;
          if (probe.sent > 1) {
            throw new StepFailure('repeated_submission', `Pressed ${describeTarget(step.target)} twice quickly; the browser sent ${probe.method} ${probe.path} ${probe.sent} times.`);
          }
        });
      } else {
        await actOn(step.target, () => locatorFor(page, step.target).click());
      }
      await page.waitForLoadState('load');
      if (page.url().startsWith('chrome-error://')) {
        throw new StepFailure('navigation_error', 'The page failed to load after this action.');
      }
      return;
    }
    case 'enterText': {
      const key = step.valueRef.slice('fixture.'.length);
      const value = values[key];
      if (value === undefined) throw new StepFailure('browser_error', `Fixture value ${step.valueRef} is not defined.`);
      if (input === 'keyboard') {
        // Reach the field by Tab, then type into whatever holds focus: the active element was just verified.
        await reachByKeyboard(step.target, async (phase) => {
          if (phase === 'perform') await page.keyboard.type(value);
          return null;
        });
        return;
      }
      await actOn(step.target, async () => {
        const field = locatorFor(page, step.target);
        await field.click();
        await field.pressSequentially(value);
      });
      return;
    }
    case 'checkpoint':
      obs.accessibilityTree = await captureAccessibilityTree(page, Object.values(values)); // evidence only (decision 0010)
      return;
    case 'assertVisible': {
      try {
        await locatorFor(page, step.target).waitFor({ state: 'visible' });
      } catch (err) {
        if (page.isClosed()) throw err;
        const facts = await collectFacts(page, step.target).catch(() => null);
        throw new StepFailure('assertion_timeout', `${describeTarget(step.target)} did not become visible within ${t.actionMs} ms.`, facts);
      }
      return;
    }
  }
}

// Zoomed in, most of a page is off screen. Scroll to the control as a person would; when it can't be seen, scroll to the
// end looking for it, so the screenshot shows where it should have been. Scrolling only: nothing is clicked or focused.
async function lookFor(page: Page, loc: Locator, ms: number): Promise<void> {
  try {
    await loc.waitFor({ state: 'visible', timeout: Math.min(ms, 1_500) });
    await loc.scrollIntoViewIfNeeded({ timeout: 1_500 });
  } catch {
    await page.mouse.wheel(0, 20_000).catch(() => undefined);
    await page.waitForTimeout(150);
  }
}

// Read-only: poll until the control is enabled, as a pointer user would wait for it.
async function waitEnabled(loc: Locator, ms: number): Promise<boolean> {
  const until = Date.now() + ms;
  for (;;) {
    if (await loc.isEnabled({ timeout: 1_000 }).catch(() => false)) return true;
    if (Date.now() >= until) return false;
    await new Promise((r) => setTimeout(r, 100));
  }
}

// Read-only geometry measurement; nothing on the page is changed.
async function measure(page: Page, png: Buffer, browserVersion: string): Promise<ProfileMeasurement> {
  const m = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    outerWidth: window.outerWidth,
    outerHeight: window.outerHeight,
    devicePixelRatio: window.devicePixelRatio,
    visualViewportScale: window.visualViewport ? window.visualViewport.scale : null,
  }));
  const size = pngSize(png);
  return { ...m, screenshotWidth: size.width, screenshotHeight: size.height, browserVersion };
}
