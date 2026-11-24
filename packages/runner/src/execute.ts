import type {
  CaptureStage, ExecutionStatus, FailureReason, Flow, ProfileMeasurement, Step, StepObservation, Target,
  TargetFacts, TaskOutcome,
} from '@releaselens/contracts';
import type { Browser, BrowserContext, Page } from 'playwright';
import { isAllowedRequest, originOf } from './egress';
import { pngSize } from './png';
import { PROFILES } from './profiles';
import { classifyTargetFailure, collectFacts, describeTarget, locatorFor } from './targets';

export type ExecuteOptions = {
  browser: Browser;
  flow: Flow;
  values: Record<string, string>;
  profileId: 'standard' | 'reflow320';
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

  let context: BrowserContext | undefined;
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
    context = await opts.browser.newContext({
      viewport: PROFILES[opts.profileId].viewport!, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'UTC',
    });
    if (opts.session) {
      await context.addCookies([{ name: opts.session.cookieName, value: opts.session.sessionId, url: opts.origin }]);
    }
    await context.route('**/*', (route) => {
      const url = route.request().url();
      if (isAllowedRequest(url, opts.origin, opts.alsoAllow)) return route.continue();
      blocked.add(originOf(url));
      return route.abort('blockedbyclient');
    });
    const page = await context.newPage();
    page.setDefaultTimeout(t.actionMs);
    page.setDefaultNavigationTimeout(t.navigationMs);
    setupDone = true;
    if (opts.signal.aborted) return { status: 'cancelled', outcome: 'not_executed', steps, measurements: null, error: null };

    const capture = async (obs: StepObservation, stage: CaptureStage): Promise<Buffer | null> => {
      try {
        const png = await page.screenshot({ timeout: 5_000 });
        obs.artifactIds.push(await opts.capture({ stepId: obs.stepId, stage, png }));
        return png;
      } catch {
        return null; // A missing screenshot is visible as an absent artifact, never a fabricated one.
      }
    };

    const deadline = Date.now() + t.executionMs;
    let failure: StepFailure | null = null;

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
        await runStep(page, step, obs, capture, opts.values, opts.origin, t);
        obs.status = 'passed';
        const png = await capture(obs, 'after');
        if (!measurements && step.type === 'navigate' && png) measurements = await measure(page, png, opts.browser);
      } catch (err) {
        failure = opts.signal.aborted
          ? new StepFailure('cancelled', 'The run was cancelled during this step.')
          : err instanceof StepFailure ? err : new StepFailure('browser_error', firstLine(err));
        obs.failure = { reason: failure.reason, message: failure.message };
        obs.targetFacts = failure.facts;
        if (failure.reason === 'cancelled') {
          obs.status = 'not_executed';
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
    await context?.close().catch(() => undefined);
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
): Promise<void> {
  // Act like a user: wait for the control to be visible, then act on it.
  // No force, no programmatic focus, no healing of locators.
  const actOn = async (target: Target, act: () => Promise<void>) => {
    try {
      await locatorFor(page, target).waitFor({ state: 'visible' });
      await act();
    } catch (err) {
      if (page.isClosed()) throw err;
      const facts = await collectFacts(page, target).catch(() => null);
      if (!facts) throw new StepFailure('browser_error', firstLine(err));
      const reason = classifyTargetFailure(facts, 'action');
      throw new StepFailure(reason, targetMessage(reason, target, facts, t.actionMs), facts);
    }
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
      await capture(obs, 'before');
      await actOn(step.target, () => locatorFor(page, step.target).click());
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
      await actOn(step.target, async () => {
        const field = locatorFor(page, step.target);
        await field.click();
        await field.pressSequentially(value);
      });
      return;
    }
    case 'checkpoint':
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

// Read-only geometry measurement; nothing on the page is changed.
async function measure(page: Page, png: Buffer, browser: Browser): Promise<ProfileMeasurement> {
  const m = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    outerWidth: window.outerWidth,
    outerHeight: window.outerHeight,
    devicePixelRatio: window.devicePixelRatio,
    visualViewportScale: window.visualViewport ? window.visualViewport.scale : null,
  }));
  const size = pngSize(png);
  return { ...m, screenshotWidth: size.width, screenshotHeight: size.height, browserVersion: browser.version() };
}
