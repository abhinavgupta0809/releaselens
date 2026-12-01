// @vitest-environment jsdom
// Test data only: hand-built RunView objects shaped like real runs.
import type { ArtifactRef, ExecutionAttempt, Explanation, Finding, ProfilePair, Review, Run, StepObservation } from '@releaselens/contracts';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { artifactUrl } from '../src/api';
import { CoverageSummary } from '../src/components/CoverageSummary';
import { EvidencePair } from '../src/components/EvidencePair';
import { ExplanationPanel } from '../src/components/ExplanationPanel';
import { ReviewPanel } from '../src/components/ReviewPanel';
import { StepTimeline } from '../src/components/StepTimeline';

afterEach(cleanup);

const STEPS = ['open', 'review', 'submit', 'success'];
const steps = (failAt: string | null): StepObservation[] => {
  const failIndex = failAt ? STEPS.indexOf(failAt) : -1;
  return STEPS.map((stepId, i) => ({
    stepId, stepType: stepId === 'success' ? 'assertVisible' : 'activate', startedAt: null, durationMs: 5, url: null,
    status: failIndex === -1 || i < failIndex ? 'passed' : i === failIndex ? 'failed' : 'not_executed',
    failure: i === failIndex ? { reason: 'target_disabled', message: 'Found 1 button "Place order"; it stayed disabled for 8000 ms.' } : null,
    targetFacts: i === failIndex ? { matchCount: 1, hiddenMatchCount: 0, visible: true, enabled: false, boundingBox: null } : null,
    artifactIds: [],
  }));
};

const shot = (id: string, side: 'baseline' | 'candidate', stepId: string, stage: 'before' | 'after' | 'failure'): ArtifactRef => ({
  id, runId: 'run_t', kind: 'screenshot', side, stepId, profileId: 'standard', stage, sha256: 'x', width: 1280, height: 960,
  contentType: 'image/png', createdAt: '2026-10-20T20:00:00.000Z',
});
const candBefore = shot('art_cand_before', 'candidate', 'submit', 'before');
const candFailureShot = shot('art_cand_failure', 'candidate', 'submit', 'failure');
const baseBeforeSubmitShot = shot('art_base_before', 'baseline', 'submit', 'before');
const baseAfterSubmitShot = shot('art_base_after', 'baseline', 'submit', 'after');
const baseAfterSuccessShot = shot('art_base_success', 'baseline', 'success', 'after');
const artifacts = [candBefore, candFailureShot, baseBeforeSubmitShot, baseAfterSubmitShot, baseAfterSuccessShot];

const attempt = (side: 'baseline' | 'candidate', failAt: string | null): ExecutionAttempt => {
  const s = steps(failAt);
  for (const a of artifacts.filter((x) => x.side === side)) s.find((x) => x.stepId === a.stepId)!.artifactIds.push(a.id);
  return {
    id: `att_${side}`, side, buildId: side === 'baseline' ? 'baseline' : 'cand-02', origin: 'http://127.0.0.1', status: 'finished',
    outcome: failAt ? 'blocked' : 'completed', startedAt: 't', finishedAt: 't', fixtureSessionId: 's',
    observedBuildBefore: 'x', observedBuildAfter: 'x', measurements: null, steps: s, error: null,
  };
};

const explanation = (overrides: Partial<Explanation>): Explanation => ({
  provenance: 'deterministic', status: 'unavailable', summary: 'The candidate did not complete step "submit". [obs:att_candidate:submit]',
  analysis: null, model: null, promptVersion: null, unavailableReason: 'not_configured', validationErrors: [], createdAt: 't', ...overrides,
});

const regressionPair: ProfilePair = {
  profileId: 'standard', verification: 'verified', label: 'Standard pointer · 1280×960 viewport · 100% zoom',
  baseline: attempt('baseline', null), candidate: attempt('candidate', 'submit'), comparison: 'observed_regression', comparisonNote: null,
};
const finding: Finding = { id: 'fnd_1', profileId: 'standard', stepId: 'submit', comparison: 'observed_regression', evidenceIds: [], explanation: explanation({}) };

const run = (overrides: Partial<Run>): Run => ({
  schemaVersion: 1, id: 'run_t', projectId: 'demo', source: 'live', status: 'completed', stage: 'finished',
  progress: { completedExecutions: 2, totalExecutions: 2 }, createdAt: '2026-10-20T20:00:00.000Z', updatedAt: 't',
  request: { candidateBuild: 'cand-02', flowId: 'checkout-v1', profiles: ['standard'], flowHash: 'abc' },
  pairs: [regressionPair], artifacts, findings: [finding], error: null, ...overrides,
});

describe('ExplanationPanel', () => {
  test.each([
    ['deterministic', explanation({}), 'Deterministic evidence summary — live AI analysis not configured.'],
    ['unavailable', explanation({ provenance: 'unavailable', unavailableReason: 'provider_error', summary: null }), 'AI explanation unavailable'],
  ])('provenance %s is labelled', (_name, e, label) => {
    render(<ExplanationPanel explanation={e} evidenceLabels={{}} />);
    expect(screen.getByText(label)).toBeTruthy();
  });

  test('live explanation shows the model id', () => {
    const analysis = {
      schemaVersion: 1 as const, title: 'Order cannot be placed', stepId: 'submit', profileId: 'standard' as const, proposedCategory: 'task_blocker' as const,
      summary: 'Place order stayed disabled.', observations: [{ text: 'Disabled for 8000 ms', evidenceIds: ['obs:att_candidate:submit'] }],
      userImpact: { statement: 'Cannot buy', affectedCondition: 'standard', proposedImpact: 'blocked' as const, evidenceIds: [] },
      suggestedCause: null, uncertainties: ['Only one profile tested'], nextChecks: [],
    };
    render(<ExplanationPanel explanation={explanation({ provenance: 'live_ai', status: 'complete', model: 'claude-haiku-5-5', analysis, summary: analysis.summary })} evidenceLabels={{}} />);
    expect(screen.getByText('Live AI explanation · claude-haiku-5-5')).toBeTruthy();
    expect(screen.getByText('Place order stayed disabled.')).toBeTruthy();
  });

  test('invalid model output lists the validation errors and is not shown as an explanation', () => {
    render(<ExplanationPanel explanation={explanation({ provenance: 'unavailable', status: 'invalid', summary: null, validationErrors: ['Cited evidence ID obs:fake is not in the supplied bundle.'] })} evidenceLabels={{}} />);
    expect(screen.getByText('AI explanation unavailable')).toBeTruthy();
    expect(screen.getByText(/obs:fake/)).toBeTruthy();
  });
});

describe('StepTimeline', () => {
  test('shows Not executed after the failure and never Passed for it', () => {
    render(<StepTimeline attempt={regressionPair.candidate!} />);
    const row = (id: string) => document.getElementById(`step-candidate-${id}`)!;
    expect(within(row('success')).getByText('Not executed')).toBeTruthy();
    expect(within(row('success')).queryByText(/passed/i)).toBeNull();
    expect(within(row('submit')).getByText(/Failed/)).toBeTruthy();
  });
});

describe('EvidencePair', () => {
  test('aligns the failed step, not a later baseline success screen', () => {
    render(<EvidencePair run={run({})} pair={regressionPair} stepId="submit" />);
    const srcs = screen.getAllByRole('img').map((i) => i.getAttribute('src'));
    expect(srcs).toContain(artifactUrl(candFailureShot.id));
    expect(srcs).toContain(artifactUrl(baseBeforeSubmitShot.id));
    expect(srcs).not.toContain(artifactUrl(baseAfterSuccessShot.id));
    expect(screen.getByText('Baseline transition (after this step)')).toBeTruthy();
  });
});

describe('CoverageSummary', () => {
  const benignPair: ProfilePair = { ...regressionPair, candidate: attempt('candidate', null), comparison: 'no_detected_regression' };

  test('benign run says No regression detected, never safe', () => {
    render(<CoverageSummary run={run({ pairs: [benignPair], findings: [] })} />);
    expect(screen.getByText('No regression detected in 1 completed comparison')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/safe/i);
  });

  test('unsupported zoom pair reads Not executed — unsupported', () => {
    const zoom: ProfilePair = { profileId: 'zoom400', verification: 'unsupported', label: 'Native 400% browser zoom — not verified; not executed', baseline: null, candidate: null, comparison: null, comparisonNote: null };
    render(<CoverageSummary run={run({ pairs: [benignPair, zoom], findings: [], status: 'partial' })} />);
    expect(screen.getByText(/Not executed — unsupported/)).toBeTruthy();
  });

  test('recorded runs carry a banner', () => {
    render(<CoverageSummary run={run({ source: 'recorded' })} />);
    expect(screen.getByText(/Recorded run from .* — not a live execution/)).toBeTruthy();
  });
});

describe('ReviewPanel', () => {
  test('one decision is saved for every check that saw the problem; note HTML renders as text', async () => {
    const saved: { findingId: string; body: unknown }[] = [];
    const save = async (findingId: string, body: { disposition: Review['disposition']; action: Review['action']; note: string }): Promise<Review> => {
      saved.push({ findingId, body });
      return { id: 'rev_1', findingId, runId: 'run_t', revision: 1, createdAt: '2026-10-20T20:05:00.000Z', ...body };
    };
    render(<ReviewPanel findings={[finding, { ...finding, id: 'fnd_2', profileId: 'zoom400' }]} reviews={[]} save={save} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Fix before release' }));
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: '<img src=x onerror=alert(1)>' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save decision' }));
    await waitFor(() => expect(screen.getByText(/Saved revision 1/)).toBeTruthy());
    expect(saved[0]).toEqual({ findingId: 'fnd_1', body: { disposition: 'confirmed_regression', action: 'fix_before_release', note: '<img src=x onerror=alert(1)>' } });
    expect(saved.map((x) => x.findingId)).toEqual(['fnd_1', 'fnd_2']);
    expect(within(screen.getByRole('status')).getByText('<img src=x onerror=alert(1)>')).toBeTruthy();
    expect(document.querySelector('img[src="x"]')).toBeNull();
  });

  test('preloads the latest saved review', () => {
    const review: Review = { id: 'rev_2', findingId: 'fnd_1', runId: 'run_t', revision: 2, disposition: 'false_alarm', action: 'no_action', note: 'ok', createdAt: '2026-10-20T20:05:00.000Z' };
    render(<ReviewPanel findings={[finding]} reviews={[review]} save={async () => review} />);
    expect((screen.getByRole('radio', { name: 'The test got it wrong' }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(/Saved revision 2/)).toBeTruthy();
  });

  test('an older decision that fits none of the choices is still shown in words', () => {
    const review: Review = { id: 'rev_3', findingId: 'fnd_1', runId: 'run_t', revision: 1, disposition: 'confirmed_regression', action: 'investigate', note: '', createdAt: '2026-10-20T20:05:00.000Z' };
    render(<ReviewPanel findings={[finding]} reviews={[review]} save={async () => review} />);
    expect(screen.getByText(/Confirmed regression, Investigate\. Saved revision 1/)).toBeTruthy();
  });

  test('a save that stops part-way says how many were saved', async () => {
    const save = async (findingId: string, body: { disposition: Review['disposition']; action: Review['action']; note: string }): Promise<Review> => {
      if (findingId === 'fnd_2') throw new Error('offline');
      return { id: 'r', findingId, runId: 'run_t', revision: 1, createdAt: '2026-10-20T20:05:00.000Z', ...body };
    };
    render(<ReviewPanel findings={[finding, { ...finding, id: 'fnd_2' }]} reviews={[]} save={save} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Release, fix later' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save decision' }));
    await waitFor(() => expect(screen.getByText(/Saved for 1 of 2 checks, then stopped: offline/)).toBeTruthy());
  });
});
