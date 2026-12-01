// Runs the unseen releases through the product's own run job as two web addresses (the "Your own app" path), with no
// model and no labels. Scoring is eval/scripts/unseen-score.ts.
//
//   pnpm tsx eval/scripts/unseen-run.ts --app shop --repeats 3 --out .eval-data/unseen-shop [--only u01,u02]
//   pnpm tsx eval/scripts/unseen-run.ts --check     (only checks that every edit finds its text)
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { deterministicExplainer } from '@releaselens/analysis';
import { FlowSchema, type ProfileId } from '@releaselens/contracts';
import { buildStoreServer } from '@releaselens/demo-store';
import { chromium } from 'playwright';
import { flowHash } from '../../packages/runner/src/index';
import { FileRunRepository } from '../../apps/api/src/adapters/file-run-repository';
import { LocalArtifactStore } from '../../apps/api/src/adapters/local-artifact-store';
import { REPO_ROOT } from '../../apps/api/src/config';
import { createFixtureClient } from '../../apps/api/src/fixture-client';
import { createRunJob, initialPairs } from '../../apps/api/src/run-job';
import { FLOW_OF, loadReleases, unseenServer } from './lib/unseen';

const { values } = parseArgs({ options: { app: { type: 'string' }, repeats: { type: 'string' }, out: { type: 'string' }, only: { type: 'string' }, check: { type: 'boolean' } } });
const PROFILES: ProfileId[] = ['standard', 'small_screen', 'zoom300', 'zoom400', 'keyboard', 'double_press', 'pointer_cancel'];
const at = (p: string) => resolve(REPO_ROOT, p);
const json = (p: string) => JSON.parse(readFileSync(at(p), 'utf8'));
const all = loadReleases(at('eval/unseen/releases.json'));
const only = values.only?.split(',');
const releases = all.filter((r) => (!values.app || r.app === values.app) && (!only || only.includes(r.id)));

if (values.check) {
  const browser = await chromium.launch();
  for (const r of releases) {
    const hit = new Set<number>();
    const app = unseenServer(r, (i) => hit.add(i));
    const origin = await app.listen({ host: '127.0.0.1', port: 0 });
    // The requests a visitor makes on live today, repeated against the release, so a broken page can't hide a later one.
    const live = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
    const liveOrigin = await live.listen({ host: '127.0.0.1', port: 0 });
    const page = await (await browser.newContext()).newPage();
    const flow = FlowSchema.parse(json(`fixtures/flows/${FLOW_OF[r.app]}.json`));
    const data = json(`fixtures/data/${flow.fixtureRef}.json`) as Record<string, string>;
    const seen: { url: string; method: string; body: string | null }[] = [];
    page.on('request', (q) => { if (q.resourceType() === 'document' && !q.redirectedFrom()) seen.push({ url: new URL(q.url()).pathname + new URL(q.url()).search, method: q.method(), body: q.postData() }); });
    for (const s of flow.steps) {
      if (s.type === 'navigate') await page.goto(liveOrigin + s.path);
      if (s.type === 'activate' && s.target.by === 'role') { await page.getByRole(s.target.role, { name: s.target.name, exact: true }).click(); await page.waitForLoadState(); }
      if (s.type === 'enterText' && s.target.by === 'label') await page.getByLabel(s.target.text, { exact: true }).fill(data[s.valueRef.slice(8)]!);
    }
    let cookie = '';
    for (const q of seen) {
      let res = await fetch(origin + q.url, { method: q.method, body: q.body ?? undefined, redirect: 'manual', headers: { cookie, ...(q.body !== null && { 'content-type': 'application/x-www-form-urlencoded' }) } });
      for (let hop = 0; hop < 4; hop += 1) {
        cookie ||= res.headers.get('set-cookie')?.split(';')[0] ?? '';
        await res.text();
        const next = res.headers.get('location');
        if (!next) break;
        res = await fetch(new URL(next, origin), { redirect: 'manual', headers: { cookie } });
      }
    }
    const missed = r.edits.map((_, i) => i).filter((i) => !hit.has(i));
    console.log(`${r.id} ${missed.length ? `edits that never found their text: ${missed.join(', ')}` : 'all edits apply'}`);
    await app.close();
    await live.close();
  }
  await browser.close();
} else {
  if (!values.out) throw new Error('--out is required');
  const dataDir = resolve(values.out);
  mkdirSync(dataDir, { recursive: true });
  const baseline = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
  const baselineOrigin = await baseline.listen({ host: '127.0.0.1', port: 0 });
  const repo = new FileRunRepository(dataDir);
  const shop = FlowSchema.parse(json('fixtures/flows/checkout-v1.json'));
  const job = createRunJob({
    repo, artifacts: new LocalArtifactStore(dataDir), fixtures: createFixtureClient(), explain: deterministicExplainer, launchBrowser: () => chromium.launch(),
    origins: { baseline: baselineOrigin, candidate: baselineOrigin }, flow: shop, values: {}, loadValues: (ref) => json(`fixtures/data/${ref}.json`),
  });
  for (let repeat = 1; repeat <= Number(values.repeats ?? '1'); repeat += 1) {
    for (const r of releases) {
      const app = unseenServer(r);
      const origin = await app.listen({ host: '127.0.0.1', port: 0 });
      const flow = FlowSchema.parse(json(`fixtures/flows/${FLOW_OF[r.app]}.json`));
      const run = await repo.create({
        request: { target: 'custom', baseline: { origin: baselineOrigin, alsoAllow: [] }, candidate: { origin, alsoAllow: [] }, flow, flowHash: flowHash(flow), profiles: PROFILES },
        pairs: initialPairs(PROFILES),
      });
      await job(run.id, new AbortController().signal);
      const done = (await repo.get(run.id))!;
      appendFileSync(join(dataDir, 'cells.jsonl'), `${JSON.stringify({
        runId: run.id, release: r.id, app: r.app, repeat, status: done.status, at: done.createdAt,
        cells: Object.fromEntries(done.pairs.map((p) => {
          const failed = p.candidate?.steps.find((s) => s.status === 'failed');
          return [p.profileId, { comparison: p.comparison, note: p.comparisonNote, step: failed?.stepId ?? null, reason: failed?.failure?.reason ?? null }];
        })),
      })}\n`);
      console.log(`${r.id} #${repeat} ${done.status}`);
      await app.close();
    }
  }
  await baseline.close();
}
