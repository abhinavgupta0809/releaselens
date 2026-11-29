// What was checked about one AI answer, and how often this kind of check was right in our evaluation. Pure.
import type { Explanation, ProfileId } from '@releaselens/contracts';
import type { EvalSummary } from './evals';

export type RuleState = 'ok' | 'failed' | 'not_checked';
export type Rule = { name: string; state: RuleState };

const RULES: [string, RegExp][] = [
  ['Right format and length', /^schema:/],
  ['Cites only evidence it was given', /Cited evidence ID/],
  ['Talks about the right step and person', /(?:stepId|profileId) .* does not match/],
  ['Doesn’t contradict what the browser saw', /contradicts|returned no finding/],
  ['Doesn’t guess the code cause', /suggestedCause|code_cause/],
  ['Doesn’t make the release call or claim what wasn’t tested', /release_verdict|conformance|assistive_tech|unexecuted_passed/],
];

/** Null when there was no AI answer to check. A format failure stops the checker, so later rules weren't reached. */
export function checkerRules(e: Explanation): Rule[] | null {
  const answered = e.provenance === 'live_ai' || e.provenance === 'saved_ai' || (e.provenance === 'unavailable' && e.status === 'invalid');
  if (!answered) return null;
  const schemaFailed = e.validationErrors.some((x) => RULES[0]![1].test(x));
  return RULES.map(([name, pattern], i) => ({
    name, state: e.validationErrors.some((x) => pattern.test(x)) ? 'failed' : schemaFailed && i > 0 ? 'not_checked' : 'ok',
  }));
}

export type Track = { caught: number; broken: number; falseAlarms: number; fine: number; aiRight: number; aiTries: number; aiModel: string | null; inSet: boolean };

/** How this kind of check did in the published evaluation. Null when there is none for it. */
export function trackRecord(s: EvalSummary | null, profileId: ProfileId, build: string | null, model: string): Track | null {
  if (!s || !s.detection.profiles.includes(profileId)) return null;
  const cells = s.detection.grid.map((g) => g.cells.find((c) => c.profile === profileId)).filter((c) => c !== undefined);
  const sum = (xs: typeof cells, f: (c: (typeof cells)[number]) => number) => xs.reduce((n, c) => n + f(c), 0);
  const broken = cells.filter((c) => c.expected);
  const fine = cells.filter((c) => !c.expected);
  const caseIds = s.models.cases.filter((c) => c.profile === profileId).map((c) => c.id);
  const tries = s.models.results.find((m) => m.model === model)?.score?.tries.filter((t) => caseIds.includes(t.caseId)) ?? [];
  return {
    caught: sum(broken, (c) => c.flagged), broken: sum(broken, (c) => c.runs), falseAlarms: sum(fine, (c) => c.flagged), fine: sum(fine, (c) => c.runs),
    aiRight: tries.filter((t) => t.pass.primary).length, aiTries: tries.length, aiModel: tries.length ? model : null,
    inSet: build !== null && s.detection.grid.some((g) => g.build === build),
  };
}
