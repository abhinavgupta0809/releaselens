import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  checkDraft, draftFromFlow, FlowSchema, type RunView, type TestCaseDraft, type TestCaseSummary, type TestCaseVersion,
  type TestCaseView,
} from '@releaselens/contracts';
import { flowHash } from '@releaselens/runner';
import type { FastifyInstance } from 'fastify';
import { describe, expect, test } from 'vitest';
import { FileRunRepository } from '../src/adapters/file-run-repository';
import { FileTestCaseRepository, loadBuiltinFlows, slugify } from '../src/adapters/file-test-case-repository';
import { LocalArtifactStore } from '../src/adapters/local-artifact-store';
import { loadConfig } from '../src/config';
import { createFixtureClient } from '../src/fixture-client';
import type { JobDispatcher } from '../src/ports';
import { buildServer } from '../src/server';
import { TestCaseError } from '../src/test-case-ports';

const root = resolve(import.meta.dirname, '../../..');
const builtins = loadBuiltinFlows(resolve(root, 'fixtures/flows'));
const flow = FlowSchema.parse(JSON.parse(readFileSync(resolve(root, 'fixtures/flows/checkout-v1.json'), 'utf8')));

const draft: TestCaseDraft = {
  name: 'Request a refund',
  task: 'Ask for a refund on a delivered order',
  fixtureRef: 'my-app',
  steps: [
    { id: 'open', type: 'navigate', path: '/orders' },
    { id: 'refund', type: 'activate', target: { by: 'role', role: 'button', name: 'Request refund', exact: true } },
    { id: 'reason', type: 'enterText', target: { by: 'label', text: 'Reason', exact: true }, valueRef: 'fixture.reason' },
    { id: 'sent', type: 'assertVisible', target: { by: 'role', role: 'status', name: 'Refund requested', exact: false } },
  ],
};

const tmp = () => mkdtempSync(join(tmpdir(), 'rl-tc-'));

describe('FileTestCaseRepository', () => {
  test('ships the fixture flows as read-only built-ins at version 1', async () => {
    const repo = new FileTestCaseRepository(tmp(), builtins);
    const list = await repo.list();
    expect(list.map((t) => [t.id, t.source, t.latestVersion])).toEqual([
      ['booking', 'builtin', 1], ['checkout', 'builtin', 1], ['signup', 'builtin', 1], ['testsmith-add-to-cart', 'builtin', 1],
    ]);
    const checkout = await repo.getVersion('checkout', 1);
    expect(checkout?.flow).toEqual(flow);
    expect(checkout?.flowHash).toBe(flowHash(flow));
    await expect(repo.saveVersion('checkout', 1, draft)).rejects.toMatchObject({ code: 'read_only' });
  });

  test('create assigns an id from the name and a versioned flow id; same names get a suffix', async () => {
    const repo = new FileTestCaseRepository(tmp(), builtins);
    const v1 = await repo.create(draft);
    expect(v1).toMatchObject({ testCaseId: 'request-a-refund', version: 1, flow: { schemaVersion: 1, id: 'request-a-refund-v1', name: 'Request a refund' } });
    expect(v1.flowHash).toBe(flowHash(v1.flow));
    expect((await repo.create(draft)).testCaseId).toBe('request-a-refund-2');
    // A saved name that collides with a built-in id never shadows it.
    expect((await repo.create({ ...draft, name: 'Checkout' })).testCaseId).toBe('checkout-2');
  });

  test('editing saves a new version and leaves the old version byte-for-byte unchanged', async () => {
    const dataDir = tmp();
    const repo = new FileTestCaseRepository(dataDir, builtins);
    const v1 = await repo.create(draft);
    const v1File = join(dataDir, 'test-cases', v1.testCaseId, 'v1.json');
    const before = readFileSync(v1File, 'utf8');
    const v2 = await repo.saveVersion(v1.testCaseId, 1, { ...draft, name: 'Request a refund (new flow)' });
    expect(v2).toMatchObject({ version: 2, flow: { id: 'request-a-refund-v2', name: 'Request a refund (new flow)' } });
    expect(readFileSync(v1File, 'utf8')).toBe(before);
    expect(await repo.getVersion(v1.testCaseId, 1)).toEqual(v1);
    const view = await repo.get(v1.testCaseId);
    expect(view?.versions.map((v) => v.version)).toEqual([1, 2]);
    expect((await repo.list())[0]).toMatchObject({ id: v1.testCaseId, latestVersion: 2, name: 'Request a refund (new flow)' });
  });

  test('an edit based on an old version is refused instead of overwriting', async () => {
    const repo = new FileTestCaseRepository(tmp(), builtins);
    const { testCaseId } = await repo.create(draft);
    await repo.saveVersion(testCaseId, 1, draft);
    const err = await repo.saveVersion(testCaseId, 1, draft).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(TestCaseError);
    expect(err).toMatchObject({ code: 'version_conflict' });
    await expect(repo.saveVersion('nope', 1, draft)).rejects.toMatchObject({ code: 'not_found' });
  });

  test('two saves racing from the same version produce exactly one new version', async () => {
    const dataDir = tmp();
    const a = new FileTestCaseRepository(dataDir, builtins);
    const b = new FileTestCaseRepository(dataDir, builtins); // a second writer with its own queue
    const { testCaseId } = await a.create(draft);
    const results = await Promise.allSettled([a.saveVersion(testCaseId, 1, draft), b.saveVersion(testCaseId, 1, draft)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(readdirSync(join(dataDir, 'test-cases', testCaseId)).sort()).toEqual(['v1.json', 'v2.json']);
  });

  test('a version file that does not match its location is refused, not trusted', async () => {
    const dataDir = tmp();
    const repo = new FileTestCaseRepository(dataDir, builtins);
    const v1 = await repo.create(draft);
    writeFileSync(join(dataDir, 'test-cases', v1.testCaseId, 'v2.json'), JSON.stringify({ ...v1, version: 1 }));
    await expect(repo.get(v1.testCaseId)).rejects.toThrow(/does not match/);
    expect((await repo.list()).some((t) => t.id === v1.testCaseId)).toBe(false);
  });

  test('slugify', () => {
    expect(slugify('  Sign in & pay!! ')).toBe('sign-in-pay');
    expect(slugify('***')).toBe('test-case');
  });
});

describe('plain-English validation', () => {
  const problemsFor = (input: unknown) => {
    const r = checkDraft(input);
    if (r.ok) throw new Error('expected problems');
    return r.problems;
  };

  test('every message is plain English: no Zod paths, patterns or codes', () => {
    const problems = problemsFor({
      name: '', task: '', fixtureRef: 'My App', extra: true,
      steps: [
        { id: 'a', type: 'navigate', path: 'checkout' },
        { id: 'b', type: 'runScript', code: 'alert(1)' },
        { id: 'c', type: 'activate', target: { by: 'role', role: 'button', name: '', exact: true, css: '.x' } },
        { id: 'd', type: 'enterText', target: { by: 'label', text: '', exact: true }, valueRef: 'fixture.my email' },
        { id: 'e', type: 'activate', target: { by: 'css', value: '.x' } },
        { id: 'f', type: 'checkpoint', label: '' },
      ],
    });
    for (const p of problems) {
      expect(p.message).not.toMatch(/steps\.\d|\/\^|Too small|Invalid|Unrecognized|regex|discriminator|expected string/i);
    }
    const byField = Object.fromEntries(problems.map((p) => [p.field, p.message]));
    expect(byField).toMatchObject({
      name: 'Give the test case a name, for example Request a refund.',
      task: 'Describe what the user is trying to do, in one sentence.',
      fixtureRef: expect.stringContaining('lowercase letters, numbers and dashes'),
      draft: expect.stringContaining('(extra)'),
      'step:0:path': 'Step 1 (Go to page): the page address must start with / and stay on the site being tested, for example /checkout.',
      'step:1': 'Step 2 is a kind of step ReleaseLens cannot run. Use Go to page, Click, Type, Check visible or Checkpoint.',
      'step:2:name': 'Step 3 (Click): type the name shown on the screen, for example Place order.',
      'step:2': expect.stringContaining('(css)'),
      'step:3:text': expect.stringContaining("Step 4 (Type): type the field's label"),
      'step:3:valueRef': expect.stringContaining('letters, numbers or underscores'),
      'step:4:by': expect.stringContaining('role and name, their label, or a test id'),
      'step:5:label': expect.stringContaining('Step 6 (Checkpoint)'),
    });
  });

  test('no steps, an absolute URL and duplicate step ids are explained', () => {
    expect(problemsFor({ ...draft, steps: [] })).toEqual([{ field: 'steps', message: 'Add at least one step.' }]);
    expect(problemsFor({ ...draft, steps: [{ id: 'a', type: 'navigate', path: '//evil.example/x' }] })[0]!.field).toBe('step:0:path');
    const dup = problemsFor({ ...draft, steps: [draft.steps[0], draft.steps[0]] });
    expect(dup).toEqual([{ field: 'step:1:id', message: 'Step 2 (Go to page): another step already uses this step id. Each step needs its own id.' }]);
  });

  test('a valid draft passes and built-in flows convert to valid drafts', () => {
    expect(checkDraft(draft)).toEqual({ ok: true, draft });
    for (const f of builtins) expect(checkDraft(draftFromFlow(f)).ok, f.id).toBe(true);
  });
});

describe('test case routes', () => {
  const enqueued: string[] = [];
  const dispatcher: JobDispatcher = { enqueue: async (id) => { enqueued.push(id); }, cancel: async () => 'not_found' };

  const makeApp = (): FastifyInstance => {
    const dataDir = tmp();
    const valuesDir = tmp();
    writeFileSync(join(valuesDir, 'my-app.json'), JSON.stringify({ reason: 'Arrived damaged' }));
    return buildServer({
      repo: new FileRunRepository(dataDir), artifacts: new LocalArtifactStore(dataDir), dispatcher, fixtures: createFixtureClient(),
      config: { ...loadConfig({}), dataDir }, flow,
      loadValues: (ref) => (ref === 'my-app' ? { reason: 'Arrived damaged' } : null),
      testCases: new FileTestCaseRepository(dataDir, builtins),
    });
  };

  test('create, read, list and version a test case over HTTP', async () => {
    const app = makeApp();
    const created = await app.inject({ method: 'POST', url: '/api/v1/test-cases', payload: { draft } });
    expect(created.statusCode).toBe(201);
    const v1 = created.json<TestCaseVersion>();
    expect(v1.flow.id).toBe('request-a-refund-v1');

    const edited = await app.inject({
      method: 'POST', url: `/api/v1/test-cases/${v1.testCaseId}/versions`,
      payload: { basedOnVersion: 1, draft: { ...draft, steps: draft.steps.slice(0, 2) } },
    });
    expect(edited.statusCode).toBe(201);
    expect(edited.json<TestCaseVersion>()).toMatchObject({ version: 2, flow: { id: 'request-a-refund-v2' } });

    const stale = await app.inject({ method: 'POST', url: `/api/v1/test-cases/${v1.testCaseId}/versions`, payload: { basedOnVersion: 1, draft } });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ error: { code: 'version_conflict' } });

    const view = (await app.inject({ url: `/api/v1/test-cases/${v1.testCaseId}` })).json<TestCaseView>();
    expect(view.versions.map((v) => v.flow.steps.length)).toEqual([4, 2]);
    const old = (await app.inject({ url: `/api/v1/test-cases/${v1.testCaseId}/versions/1` })).json<TestCaseVersion>();
    expect(old).toEqual(v1);

    const list = (await app.inject({ url: '/api/v1/test-cases' })).json<{ testCases: TestCaseSummary[] }>().testCases;
    expect(list.map((t) => t.id)).toEqual([v1.testCaseId, 'booking', 'checkout', 'signup', 'testsmith-add-to-cart']);

    expect((await app.inject({ url: '/api/v1/test-cases/missing' })).statusCode).toBe(404);
    expect((await app.inject({ url: `/api/v1/test-cases/${v1.testCaseId}/versions/9` })).statusCode).toBe(404);
    expect((await app.inject({ url: `/api/v1/test-cases/${v1.testCaseId}/versions/abc` })).statusCode).toBe(404);
  });

  test('rejects unknown step types, unknown keys and malformed envelopes with plain-English problems; nothing is saved', async () => {
    const app = makeApp();
    const cases: unknown[] = [
      { draft: { ...draft, steps: [{ id: 'x', type: 'runScript', code: 'process.exit()' }] } },
      { draft: { ...draft, steps: [{ ...draft.steps[0], selector: '#x' }] } },
      { draft: { ...draft, script: 'x' } },
    ];
    for (const payload of cases) {
      const res = await app.inject({ method: 'POST', url: '/api/v1/test-cases', payload: payload as object });
      expect(res.statusCode).toBe(400);
      const body = res.json<{ error: { code: string; message: string; problems: { field: string; message: string }[] } }>();
      expect(body.error.code).toBe('validation_error');
      expect(body.error.problems.length).toBeGreaterThan(0);
      expect(body.error.message).not.toMatch(/steps\.\d|Unrecognized|discriminator/);
    }
    for (const payload of [{ draft, id: 'chosen-by-client' }, { flow: draft }, []]) {
      const res = await app.inject({ method: 'POST', url: '/api/v1/test-cases', payload: payload as object });
      expect(res.statusCode).toBe(400);
    }
    const noBase = await app.inject({ method: 'POST', url: '/api/v1/test-cases/checkout/versions', payload: { draft } });
    expect(noBase.statusCode).toBe(400);
    expect((await app.inject({ url: '/api/v1/test-cases' })).json<{ testCases: TestCaseSummary[] }>().testCases).toHaveLength(4);
  });

  test('built-ins are read-only over HTTP', async () => {
    const app = makeApp();
    const res = await app.inject({ method: 'POST', url: '/api/v1/test-cases/checkout/versions', payload: { basedOnVersion: 1, draft } });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: { code: 'read_only' } });
  });

  test('a run started from a saved version stores that exact flow, and later edits do not change it', async () => {
    const app = makeApp();
    const v1 = (await app.inject({ method: 'POST', url: '/api/v1/test-cases', payload: { draft } })).json<TestCaseVersion>();
    const started = await app.inject({
      method: 'POST', url: '/api/v1/projects/demo/runs',
      payload: { target: 'custom', baselineUrl: 'http://localhost:5000', candidateUrl: 'http://localhost:5001', flow: v1.flow, profiles: ['standard'] },
    });
    expect(started.statusCode).toBe(202);
    const { runId } = started.json<{ runId: string }>();
    expect(enqueued).toContain(runId);

    await app.inject({ method: 'POST', url: `/api/v1/test-cases/${v1.testCaseId}/versions`, payload: { basedOnVersion: 1, draft: { ...draft, name: 'Changed' } } });
    const { run } = (await app.inject({ url: `/api/v1/runs/${runId}` })).json<RunView>();
    expect(run.request.target).toBe('custom');
    if (run.request.target !== 'custom') return;
    expect(run.request.flow).toEqual(v1.flow);
    expect(run.request.flowHash).toBe(v1.flowHash);
  });

  test('without a test case repository the routes are absent', async () => {
    const dataDir = tmp();
    const app = buildServer({
      repo: new FileRunRepository(dataDir), artifacts: new LocalArtifactStore(dataDir), dispatcher, fixtures: createFixtureClient(),
      config: { ...loadConfig({}), dataDir }, flow,
    });
    expect((await app.inject({ url: '/api/v1/test-cases' })).statusCode).toBe(404);
  });
});
