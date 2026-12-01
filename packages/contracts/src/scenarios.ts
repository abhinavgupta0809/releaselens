import type { CandidateBuildId, DemoFlowId } from './enums';

// The three demo apps (decision 0012). Labels are neutral on purpose: no text
// here may say what is different about a release.
export type ScenarioId = 'shop' | 'clinic' | 'event';

export type Scenario = {
  id: ScenarioId;
  name: string;
  task: string;
  flowId: DemoFlowId;
  startPath: string;
  builds: { id: CandidateBuildId; label: string }[];
};

const releases = (ids: CandidateBuildId[]) => ids.map((id, i) => ({ id, label: `Next release ${'ABCDE'[i]}` }));

export const SCENARIOS: Scenario[] = [
  { id: 'shop', name: 'Shop', task: 'Buy a bag', flowId: 'checkout-v1', startPath: '/products', builds: releases(['cand-08', 'cand-09', 'cand-10', 'cand-11', 'cand-21']) },
  { id: 'clinic', name: 'Clinic', task: 'Book a visit', flowId: 'booking-v1', startPath: '/clinic', builds: releases(['cand-12', 'cand-13', 'cand-14', 'cand-15', 'cand-20']) },
  { id: 'event', name: 'Event', task: 'Reserve a seat', flowId: 'signup-v1', startPath: '/event', builds: releases(['cand-16', 'cand-17', 'cand-18', 'cand-19']) },
];

/** Builds from before decision 0012; they all change the shop. */
export const EARLIER_BUILDS: CandidateBuildId[] = ['cand-01', 'cand-02', 'cand-03', 'cand-04', 'cand-05', 'cand-06', 'cand-07'];

export const scenarioOfBuild = (id: CandidateBuildId): Scenario =>
  SCENARIOS.find((s) => s.builds.some((b) => b.id === id)) ?? SCENARIOS[0]!;

/** The flow a demo build must run with. */
export const flowIdOfBuild = (id: CandidateBuildId): DemoFlowId => scenarioOfBuild(id).flowId;
