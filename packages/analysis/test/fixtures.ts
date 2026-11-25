// Test data only: hand-built evidence shaped like a cand-02 standard run.
import type { ExecutionAttempt, FindingAnalysis, ProfilePair, Run } from '@releaselens/contracts';
import type { EvidenceBundle } from '../src/index';

export const IDS = {
  candSubmit: 'obs:att_c:submit',
  baseSubmit: 'obs:att_b:submit',
  baseSuccess: 'obs:att_b:success',
  candSuccess: 'obs:att_c:success',
  candBefore: 'art_00000000-0000-4000-8000-000000000001',
  candFailure: 'art_00000000-0000-4000-8000-000000000002',
  baseBefore: 'art_00000000-0000-4000-8000-000000000003',
  baseAfter: 'art_00000000-0000-4000-8000-000000000004',
};

export const bundle: EvidenceBundle = {
  task: 'Buy one item using the prepared test account',
  profileLabel: 'Standard pointer · 1280×960 viewport · 100% zoom',
  baselineOutcome: 'completed',
  candidateOutcome: 'blocked',
  failedStepId: 'submit',
  items: [
    { id: IDS.candSubmit, kind: 'observation', side: 'candidate', status: 'failed', stepId: 'submit', text: 'candidate · step "submit" (activate) · failed · target_disabled: Found 1 button "Place order"; it stayed disabled for 8000 ms.' },
    { id: IDS.baseSubmit, kind: 'observation', side: 'baseline', status: 'passed', stepId: 'submit', text: 'baseline · step "submit" (activate) · passed' },
    { id: IDS.baseSuccess, kind: 'observation', side: 'baseline', status: 'passed', stepId: 'success', text: 'baseline · step "success" (assertVisible) · passed' },
    { id: IDS.candSuccess, kind: 'observation', side: 'candidate', status: 'not_executed', stepId: 'success', text: 'candidate · step "success" (assertVisible) · not executed' },
    { id: IDS.candBefore, kind: 'screenshot', side: 'candidate', stepId: 'submit', text: 'candidate viewport screenshot, stage "before"' },
    { id: IDS.candFailure, kind: 'screenshot', side: 'candidate', stepId: 'submit', text: 'candidate viewport screenshot, stage "failure"' },
    { id: IDS.baseBefore, kind: 'screenshot', side: 'baseline', stepId: 'submit', text: 'baseline viewport screenshot, stage "before"' },
    { id: IDS.baseAfter, kind: 'screenshot', side: 'baseline', stepId: 'submit', text: 'baseline viewport screenshot, stage "after"' },
  ],
  imageIds: [IDS.candBefore, IDS.candFailure, IDS.baseBefore, IDS.baseAfter],
};

const attempt = (side: 'baseline' | 'candidate', outcome: 'completed' | 'blocked'): ExecutionAttempt => ({
  id: side === 'baseline' ? 'att_b' : 'att_c', side, buildId: side === 'baseline' ? 'baseline' : 'cand-02',
  origin: 'http://127.0.0.1:4100', status: 'finished', outcome, startedAt: 't', finishedAt: 't', fixtureSessionId: 's',
  observedBuildBefore: 'x', observedBuildAfter: 'x', measurements: null, error: null,
  steps: [
    { stepId: 'submit', stepType: 'activate', status: outcome === 'blocked' ? 'failed' : 'passed', startedAt: null, durationMs: 1, url: null,
      failure: outcome === 'blocked' ? { reason: 'target_disabled', message: 'Found 1 button "Place order"; it stayed disabled for 8000 ms.' } : null,
      targetFacts: null, artifactIds: [] },
  ],
});

export const pair: ProfilePair = {
  profileId: 'standard', verification: 'verified', label: bundle.profileLabel,
  baseline: attempt('baseline', 'completed'), candidate: attempt('candidate', 'blocked'),
  comparison: 'observed_regression', comparisonNote: null,
};

export const run = { id: 'run_test', request: { flowHash: 'abc123' } } as unknown as Run;
export const finding = { id: 'fnd_test', stepId: 'submit', evidenceIds: bundle.items.map((i) => i.id) };

export const analysis = (overrides: Partial<FindingAnalysis> = {}): FindingAnalysis => ({
  schemaVersion: 1,
  title: 'Order cannot be placed in the candidate',
  stepId: 'submit',
  profileId: 'standard',
  proposedCategory: 'task_blocker',
  summary: 'The Place order button stayed disabled, so the candidate never reached the confirmation.',
  observations: [{ text: 'Place order was disabled for 8000 ms.', evidenceIds: [IDS.candSubmit, IDS.candFailure] }],
  userImpact: {
    statement: 'A shopper cannot complete checkout.',
    affectedCondition: 'Standard pointer profile',
    proposedImpact: 'blocked',
    evidenceIds: [IDS.candSubmit, IDS.baseSuccess],
  },
  suggestedCause: null,
  uncertainties: [],
  nextChecks: ['Check why the button is disabled when the cart has items.'],
  ...overrides,
});

export const response = (findings: FindingAnalysis[], noFindingReason: string | null = null) => ({ findings, noFindingReason });
