// @vitest-environment jsdom
// Test data only: recorded runs and hand-edited copies of them.
import type { ProfilePair, Run } from '@releaselens/contracts';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { Replay } from '../src/components/Replay';
import { buildReplay } from '../src/replay';

afterEach(cleanup);
const load = (path: string): Run => JSON.parse(readFileSync(resolve(__dirname, '../../..', path), 'utf8')) as Run;
const REGRESSION = () => load('fixtures/recorded-runs/run_mvhcpcp5_78a9ee/manifest.json'); // cand-02 standard
const BENIGN = () => load('fixtures/recorded-runs/run_mvhcprzi_786dab/manifest.json');
const KEYBOARD = () => load('eval/cases/dev-v2/cand-04-keyboard-submit/manifest.json');
const SLIP = () => load('eval/cases/dev-v2/cand-06-pointer_cancel-submit/manifest.json');
const pairOf = (run: Run, id: string): ProfilePair => run.pairs.find((p) => p.profileId === id)!;
const stageOf = (run: Run, id: string | null) => run.artifacts.find((a) => a.id === id)?.stage ?? null;

describe('buildReplay', () => {
  test('plays shared steps in flow order and stops at the first difference; nothing after it is shown', () => {
    const run = REGRESSION();
    const r = buildReplay(run, pairOf(run, 'standard'));
    expect(r.frames.map((f) => f.stepId)).toEqual(['open', 'add', 'cart', 'checkout', 'name', 'address', 'review', 'review-state', 'submit', 'submit']);
    expect(r.stop).toEqual({ stepId: 'submit', step: 9, total: 10 });
    const [before, after] = r.frames.slice(-2);
    expect(stageOf(run, before!.baseline.artifactId)).toBe('before');
    expect(stageOf(run, before!.candidate.artifactId)).toBe('before');
    expect(stageOf(run, after!.baseline.artifactId)).toBe('after');
    expect(stageOf(run, after!.candidate.artifactId)).toBe('failure');
    expect(after!.baseline.status).toBe('passed');
    expect(after!.candidate.status).toBe('failed');
    expect(after!.candidate.mark).toMatchObject({ kind: 'box' });
    expect(after!.baseline.mark).toBeNull(); // passed steps record no box, so none is drawn
  });

  test('every frame uses screenshots of its own step and side only', () => {
    const run = KEYBOARD();
    for (const f of buildReplay(run, pairOf(run, 'keyboard')).frames) {
      for (const side of ['baseline', 'candidate'] as const) {
        const ref = run.artifacts.find((a) => a.id === f[side].artifactId);
        if (ref) expect([ref.stepId, ref.side, ref.profileId]).toEqual([f.stepId, side, 'keyboard']);
      }
    }
  });

  test('a benign run replays every step and has no stop', () => {
    const run = BENIGN();
    const r = buildReplay(run, pairOf(run, 'standard'));
    expect(r.frames).toHaveLength(10);
    expect(r.stop).toBeNull();
  });

  test('a missing screenshot is reported as missing, never replaced by another one', () => {
    const run = BENIGN();
    run.artifacts = run.artifacts.filter((a) => !(a.side === 'candidate' && a.stepId === 'cart'));
    const cart = buildReplay(run, pairOf(run, 'standard')).frames.find((f) => f.stepId === 'cart')!;
    expect(cart.candidate.artifactId).toBeNull();
    expect(cart.baseline.artifactId).not.toBeNull();
  });

  test('keyboard: the recorded Tab stops are listed for both sides at the failing step', () => {
    const run = KEYBOARD();
    const r = buildReplay(run, pairOf(run, 'keyboard'));
    expect(r.tabStops!.candidate.map((s) => s.label)).toEqual(['Demo Store', 'View cart', '(nothing)', 'Demo Store']);
    expect(r.tabStops!.candidate.some((s) => s.isTarget)).toBe(false);
    expect(r.tabStops!.baseline.at(-1)).toMatchObject({ label: 'Place order', isTarget: true });
  });

  test('slip-off: a probe frame draws the recorded path on the before screenshot and says what happened on each side', () => {
    const run = SLIP();
    const r = buildReplay(run, pairOf(run, 'pointer_cancel'));
    const probe = r.frames.find((f) => f.phase === 'probe')!;
    expect(stageOf(run, probe.baseline.artifactId)).toBe('before');
    expect(stageOf(run, probe.candidate.artifactId)).toBe('before');
    expect(probe.candidate.mark).toMatchObject({ kind: 'path' });
    expect(probe.baseline.caption).toBe('Let go outside the button: nothing happened');
    expect(probe.candidate.caption).toBe('Let go outside the button: it went through anyway');
    // The baseline's success screenshot comes from the real click afterwards, so it must not sit beside the failure.
    const last = r.frames.at(-1)!;
    expect(stageOf(run, last.baseline.artifactId)).toBe('before');
    expect(last.baseline.caption).toMatch(/Still here/);
    expect(stageOf(run, last.candidate.artifactId)).toBe('failure');
  });

  test('a run cancelled before anything ran gives no frames', () => {
    const run = BENIGN();
    const pair = { ...pairOf(run, 'standard'), baseline: null, candidate: null };
    expect(buildReplay(run, pair)).toEqual({ frames: [], stop: null, tabStops: null });
  });
});

describe('Replay', () => {
  test('opens on the moment the versions differ and steps back and forward', () => {
    const run = REGRESSION();
    render(<Replay run={run} pair={pairOf(run, 'standard')} />);
    expect(screen.getByText('Live today')).toBeTruthy();
    expect(screen.getByText('Next release')).toBeTruthy();
    expect(screen.getByText(/Replay of real screenshots, slowed down/)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toMatch(/Step 9 of 10/);
    expect(screen.getByText('Stuck here')).toBeTruthy();
    // It opens on the two "before" screens, then Next shows what each did.
    expect(screen.getAllByRole('img').map((i) => stageOf(run, i.getAttribute('src')!.split('/').at(-2)!))).toEqual(['before', 'before']);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getAllByRole('img').map((i) => stageOf(run, i.getAttribute('src')!.split('/').at(-2)!))).toEqual(['after', 'failure']);
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    expect(screen.getByRole('status').textContent).toMatch(/Step 1 of 10/);
    expect(screen.queryByText('Stuck here')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('status').textContent).toMatch(/Step 2 of 10/);
  });

  test('a slipped press that went through is not called stuck', () => {
    const run = SLIP();
    render(<Replay run={run} pair={pairOf(run, 'pointer_cancel')} />);
    expect(screen.getByText('Went through')).toBeTruthy();
    expect(screen.getByText('Cancelled')).toBeTruthy();
    expect(screen.queryByText('Stuck here')).toBeNull();
  });

  test('a frame without a screenshot says so', () => {
    const run = REGRESSION();
    run.artifacts = [];
    render(<Replay run={run} pair={pairOf(run, 'standard')} />);
    expect(screen.getAllByText('No screenshot recorded for this step.').length).toBe(2);
  });
});
