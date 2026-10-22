import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { FlowSchema, type RunView } from '@releaselens/contracts';
import { buildStoreServer } from '@releaselens/demo-store';
import type { FastifyInstance } from 'fastify';
import { chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { FileRunRepository } from '../src/adapters/file-run-repository';
import { InProcessDispatcher } from '../src/adapters/in-process-dispatcher';
import { LocalArtifactStore } from '../src/adapters/local-artifact-store';
import { loadConfig } from '../src/config';
import { deterministicExplainer } from '../src/explainer';
import { createFixtureClient } from '../src/fixture-client';
import { createValuesLoader, missingValueKeys } from '../src/fixture-values';
import { createRunJob } from '../src/run-job';
import { buildServer } from '../src/server';
import { checkTargetUrl, isNonPublicAddress, type ResolveHost } from '../src/target-urls';

const root = resolve(import.meta.dirname, '../../..');
const flow = FlowSchema.parse(JSON.parse(readFileSync(resolve(root, 'fixtures/flows/checkout-v1.json'), 'utf8')));
const runsUrl = '/api/v1/projects/demo/runs';

// Hosts are never resolved over the network in tests.
const fakeDns = (table: Record<string, string[]>): ResolveHost => async (host) => {
  if (!table[host]) throw new Error('ENOTFOUND');
  return table[host]!;
};
const dns = fakeDns({ 'public.example.test': ['93.184.216.34'], 'internal.example.test': ['10.0.0.7'], 'mixed.example.test': ['93.184.216.34', '169.254.169.254'] });
const allowed = ['public.example.test', 'internal.example.test', 'mixed.example.test', 'missing.example.test'];

describe('target URL checks', () => {
  test('loopback is always allowed and normalised to its origin', async () => {
    expect(await checkTargetUrl('http://localhost:5000', [], dns)).toEqual({ ok: true, origin: 'http://localhost:5000' });
    expect(await checkTargetUrl('http://127.0.0.1:5001/', [], dns)).toEqual({ ok: true, origin: 'http://127.0.0.1:5001' });
    expect(await checkTargetUrl('http://[::1]:5002', [], dns)).toEqual({ ok: true, origin: 'http://[::1]:5002' });
  });

  test('rejects other schemes, credentials, paths, queries and fragments', async () => {
    for (const url of [
      'file:///etc/passwd', 'javascript:alert(1)', 'ftp://localhost/', 'http://user:pw@localhost:5000',
      'http://localhost:5000/admin', 'http://localhost:5000/?x=1', 'http://localhost:5000/#top', 'not a url',
    ]) {
      expect((await checkTargetUrl(url, allowed, dns)).ok, url).toBe(false);
    }
  });

  test('public hosts need the allowlist; other loopback-looking hosts are not special', async () => {
    expect(await checkTargetUrl('https://public.example.test', [], dns)).toMatchObject({ ok: false, message: expect.stringContaining('RL_ALLOWED_TARGET_HOSTS') });
    expect(await checkTargetUrl('https://public.example.test', allowed, dns)).toEqual({ ok: true, origin: 'https://public.example.test' });
    expect((await checkTargetUrl('http://127.0.0.2:5000', [], dns)).ok).toBe(false);
    expect((await checkTargetUrl('http://0.0.0.0:5000', [], dns)).ok).toBe(false);
  });

  test('an allowlisted host that resolves to any non-public address is refused', async () => {
    expect(await checkTargetUrl('https://internal.example.test', allowed, dns)).toMatchObject({ ok: false, message: expect.stringContaining('10.0.0.7') });
    expect(await checkTargetUrl('https://mixed.example.test', allowed, dns)).toMatchObject({ ok: false, message: expect.stringContaining('169.254.169.254') });
    expect(await checkTargetUrl('https://missing.example.test', allowed, dns)).toMatchObject({ ok: false, message: expect.stringContaining('could not be resolved') });
  });

  test('non-public address ranges', () => {
    for (const a of ['10.1.2.3', '172.16.0.1', '192.168.1.1', '127.0.0.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', 'garbage']) {
      expect(isNonPublicAddress(a), a).toBe(true);
    }
    for (const a of ['93.184.216.34', '8.8.8.8', '2606:4700::1111']) expect(isNonPublicAddress(a), a).toBe(false);
  });
});

describe('fixture values', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rl-values-'));
  writeFileSync(join(dir, 'shop.json'), JSON.stringify({ email: 'committed@example.test', password: 'placeholder' }));
  writeFileSync(join(dir, 'shop.local.json'), JSON.stringify({ email: 'local@example.test', password: 'local-secret', count: 3 }));
  writeFileSync(join(dir, 'broken.json'), '{not json');
  const load = createValuesLoader(dir);

  test('a .local.json file wins and only string values are kept', () => {
    expect(load('shop')).toEqual({ email: 'local@example.test', password: 'local-secret' });
  });

  test('refs that could escape the directory, missing and malformed files load nothing', () => {
    for (const ref of ['../shop', 'shop/../../x', '.hidden', 'Shop', '']) expect(load(ref), ref).toBeNull();
    expect(load('absent')).toBeNull();
    expect(load('broken')).toBeNull();
  });

  test('missing keys are reported by name', () => {
    expect(missingValueKeys(flow, null)).toEqual(['fullName', 'address']);
    expect(missingValueKeys(flow, { fullName: 'x' })).toEqual(['address']);
    expect(missingValueKeys(flow, { fullName: 'x', address: 'y' })).toEqual([]);
  });
});

describe('custom runs over HTTP', () => {
  const baselineStore = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
  const candidateStore = buildStoreServer({ role: 'candidate', initialBuild: 'cand-02' });
  const valuesDir = mkdtempSync(join(tmpdir(), 'rl-values-'));
  // A distinctive value so the test can prove it never reaches the manifest or the explanation.
  const secretName = 'Zelda Uniquevalue-7f3a';
  writeFileSync(join(valuesDir, `${flow.fixtureRef}.local.json`), JSON.stringify({ fullName: secretName, address: '1 Synthetic Way' }));
  let origins: { baseline: string; candidate: string };

  beforeAll(async () => {
    origins = {
      baseline: await baselineStore.listen({ host: '127.0.0.1', port: 0 }),
      candidate: await candidateStore.listen({ host: '127.0.0.1', port: 0 }),
    };
  });
  afterAll(async () => {
    await baselineStore.close();
    await candidateStore.close();
  });

  function makeApp(): { app: FastifyInstance; dataDir: string } {
    const dataDir = mkdtempSync(join(tmpdir(), 'rl-custom-api-'));
    const config = { ...loadConfig({ RL_ALLOWED_TARGET_HOSTS: 'internal.example.test' }), dataDir };
    const repo = new FileRunRepository(dataDir);
    const artifacts = new LocalArtifactStore(dataDir);
    const fixtures = createFixtureClient();
    const loadValues = createValuesLoader(valuesDir);
    const dispatcher = new InProcessDispatcher(createRunJob({
      repo, artifacts, fixtures, explain: deterministicExplainer, launchBrowser: () => chromium.launch(),
      origins: config.origins, flow, values: {}, loadValues, timeouts: { actionMs: 2_000, navigationMs: 5_000 },
    }));
    return { app: buildServer({ repo, artifacts, dispatcher, fixtures, config, flow, loadValues, resolveHost: dns }), dataDir };
  }

  const body = (over: Record<string, unknown> = {}) => ({
    target: 'custom', baselineUrl: origins.baseline, candidateUrl: origins.candidate, flow, profiles: ['standard'], ...over,
  });
  const post = (app: FastifyInstance, payload: unknown) => app.inject({ method: 'POST', url: runsUrl, payload: payload as object });

  test('options report the allowlisted hosts', async () => {
    const { app } = makeApp();
    expect((await app.inject('/api/v1/options')).json().customTargets).toEqual({ allowedHosts: ['internal.example.test'] });
  });

  test('unsafe targets and missing values are refused before anything runs', async () => {
    const { app } = makeApp();
    const notAllowed = await post(app, body({ candidateUrl: 'https://example.com' }));
    expect(notAllowed.statusCode).toBe(400);
    expect(notAllowed.json().error.code).toBe('target_not_allowed');
    expect((await post(app, body({ baselineAlsoAllow: ['https://internal.example.test'] }))).json().error.code).toBe('target_not_allowed');
    const missing = await post(app, body({ flow: { ...flow, fixtureRef: 'no-such-values' } }));
    expect(missing.json().error).toMatchObject({ code: 'fixture_values_missing', message: expect.stringContaining('fullName, address') });
    expect((await post(app, body({ flow: { ...flow, steps: [{ id: 'x', type: 'navigate', path: 'https://evil.test/' }] } }))).json().error.code).toBe('validation_error');
    expect((await app.inject('/api/v1/runs')).json().runs).toEqual([]);
  });

  test('a custom run finds the regression; typed values never reach the manifest or explanation', async () => {
    const { app, dataDir } = makeApp();
    const created = await post(app, body());
    expect(created.statusCode).toBe(202);
    const id = created.json().runId as string;
    let view: RunView;
    const deadline = Date.now() + 60_000;
    do {
      await new Promise((r) => setTimeout(r, 200));
      view = (await app.inject(`/api/v1/runs/${id}`)).json();
    } while (!['completed', 'partial', 'failed', 'cancelled'].includes(view.run.status) && Date.now() < deadline);

    expect(view.run.request).toMatchObject({
      target: 'custom', baseline: { origin: origins.baseline, alsoAllow: [] }, candidate: { origin: origins.candidate, alsoAllow: [] },
    });
    expect(view.run.pairs[0]!.comparison).toBe('observed_regression');
    expect(view.run.findings[0]!.stepId).toBe('submit');

    const runDir = join(dataDir, 'runs', id);
    const textFiles = readdirSync(runDir).filter((f) => f.endsWith('.json') || f.endsWith('.jsonl'));
    for (const f of textFiles) expect(readFileSync(join(runDir, f), 'utf8')).not.toContain(secretName);
    expect(JSON.stringify(view.run.findings)).not.toContain(secretName);
  });
});
