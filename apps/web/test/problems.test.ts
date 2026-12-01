import type { ProfileId, ProfilePair, Run } from '@releaselens/contracts';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { DECISIONS, NOT_TESTED, peopleOf, problemsOf, stepsToSee, summaryOf, ticketOf, verdictOf } from '../src/problems';

const recorded = (id: string): Run => JSON.parse(readFileSync(resolve(__dirname, `../../../fixtures/recorded-runs/${id}/manifest.json`), 'utf8')) as Run;
const REGRESSION = 'run_mvhcpcp5_78a9ee';
const BENIGN = 'run_mvhcprzi_786dab';
const REFLOW = 'run_mvhcpu0d_eef169';

/** The recorded narrow-screen failure, as if several checks had seen it. */
const seenBy = (...ids: ProfileId[]): Run => {
  const run = recorded(REFLOW);
  const bad = run.pairs.find((p) => p.profileId === 'reflow320')!;
  const pairs = ids.map((id): ProfilePair => ({ ...structuredClone(bad), profileId: id }));
  return { ...run, pairs, findings: pairs.map((p) => ({ ...run.findings[0]!, id: `fnd_${p.profileId}`, profileId: p.profileId })) };
};

describe('problems', () => {
  test('the same bug seen by three checks is one problem, with one decision covering all three', () => {
    const [p, ...more] = problemsOf(seenBy('small_screen', 'zoom300', 'zoom400'));
    expect(more).toEqual([]);
    expect(p!.pairs.map((x) => x.profileId)).toEqual(['small_screen', 'zoom300', 'zoom400']);
    expect(p!.findings).toHaveLength(3);
    expect(p!.title).toBe('“Place order” is missing from the screen');
    expect(p!.impact).toMatch(/^People on a phone-sized screen and people zoomed in to 300% or 400% can’t .+\. Live today, they can\.$/);
  });

  test('a different reason or step is a different problem', () => {
    const run = seenBy('small_screen', 'keyboard');
    run.pairs[1]!.candidate!.steps.find((s) => s.status === 'failed')!.failure!.reason = 'not_keyboard_reachable';
    expect(problemsOf(run).map((p) => p.title)).toEqual(['“Place order” is missing from the screen', '“Place order” can’t be reached without a mouse']);
  });

  test('a covered control and a second press read in plain words, and neither claims more than was seen', () => {
    const run = seenBy('zoom400', 'double_press');
    const reasonOf = (i: number) => run.pairs[i]!.candidate!.steps.find((s) => s.status === 'failed')!.failure!;
    reasonOf(0).reason = 'target_covered';
    reasonOf(1).reason = 'repeated_submission';
    const [covered, twice] = problemsOf(run);
    expect(covered!.title).toBe('“Place order” is covered by something else');
    expect(twice).toMatchObject({ title: '“Place order” counts twice when it’s pressed twice', severity: 'May happen twice' });
    expect(twice!.impact).toMatch(/may .* twice\. .* whether a server ignores the second one wasn’t tested/);
    expect(stepsToSee(run, twice!, run.pairs[1]!).at(-1)).toBe('Press “Place order” twice, quickly.');
  });

  test('a problem today’s version has too is not called new', () => {
    const run = seenBy('small_screen');
    run.pairs[0]!.comparison = 'preexisting_failure';
    const [p] = problemsOf(run);
    expect(p).toMatchObject({ isNew: false, severity: 'Already broken today' });
    expect(p!.impact).toMatch(/today either\. This release didn’t cause it/);
    expect(verdictOf(run, [p!]).tone).toBe('unsure');
  });

  test('disabled reads as switched off, and nothing failed means no problems', () => {
    expect(problemsOf(recorded(REGRESSION))[0]!.title).toBe('“Place order” is there but switched off');
    expect(problemsOf(recorded(BENIGN))).toEqual([]);
  });
});

describe('verdict', () => {
  test('never says a release is fine, only that nothing new was found in what ran', () => {
    const v = verdictOf(recorded(BENIGN), []);
    expect(v).toMatchObject({ tone: 'ok', label: 'No new problem found' });
    expect(`${v.label} ${v.headline} ${NOT_TESTED.join(' ')}`).not.toMatch(/safe|ready to|ship it/i);
  });

  test('checks that didn’t run keep it from reading as clear', () => {
    const run = recorded(REFLOW);
    const partial = { ...run, pairs: run.pairs.filter((p) => p.profileId !== 'reflow320') };
    expect(verdictOf(partial, problemsOf(partial))).toMatchObject({ tone: 'unsure', label: 'No new problem, but not everything ran' });
  });

  test('a cancelled run has no clear result', () => {
    expect(verdictOf({ ...recorded(BENIGN), status: 'cancelled' }, []).label).toBe('No clear result');
  });
});

describe('what can be copied', () => {
  test('a ticket has the steps, expected and actual, and no AI words', () => {
    const run = seenBy('zoom400');
    const [p] = problemsOf(run);
    const ticket = ticketOf(run, p!);
    expect(ticket).toMatch(/^# “Place order” is missing from the screen/);
    expect(ticket).toMatch(/zoomed to 400%/);
    expect(ticket).toMatch(/\*\*Expected:\*\* “Place order” works, as it does today\./);
    expect(ticket).toMatch(/Seen by an automated browser test/);
    expect(ticket).not.toContain(run.findings[0]!.explanation.summary ?? 'no summary');
    expect(stepsToSee(run, p!, run.pairs[0]!).at(-1)).toBe('Look for “Place order” and press it.');
  });

  test('a summary lists every check and the decision', () => {
    const run = seenBy('small_screen', 'zoom400');
    const problems = problemsOf(run);
    expect(summaryOf(run, problems, [])).toMatch(/- Small screen: can’t finish\n- Zoomed in to 400%: can’t finish/);
    expect(summaryOf(run, problems, [])).toMatch(/Decision: not made yet/);
    const review = { id: 'r', findingId: 'fnd_zoom400', runId: run.id, revision: 1, disposition: 'confirmed_regression' as const, action: 'fix_before_release' as const, note: '', createdAt: '2026-12-01T00:00:00.000Z' };
    expect(summaryOf(run, problems, [review])).toMatch(/Decision: Fix before release/);
  });

  test('people read as a sentence, and every choice saves a different pair of values', () => {
    expect(peopleOf(seenBy('zoom300', 'zoom400').pairs)).toBe('people zoomed in to 300% or 400%');
    expect(peopleOf(seenBy('keyboard', 'zoom400').pairs)).toBe('people who don’t use a mouse and people zoomed in to 400%');
    expect(new Set(DECISIONS.map((d) => `${d.disposition}/${d.action}`)).size).toBe(DECISIONS.length);
  });
});
