// Frozen evaluation cases (EVALUATION_PLAN §9.3, EV-01). A case is one real
// finding's evidence: the run manifest plus the screenshots its bundle sends
// to the model, hash-checked. The bundle is rebuilt from that evidence at
// call time, so a later bundle change (EV-03) runs on the same evidence and
// is visible as `bundleChanged`.
//
// This module feeds the model. It must never read evaluator ground truth.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildEvidenceBundle, type EvidenceBundle } from '@releaselens/analysis';
import { FlowSchema, type Finding, type ProfilePair, type Run } from '@releaselens/contracts';
import { migrateManifest } from '../../../apps/api/src/adapters/file-run-repository';

const REPO_ROOT = resolve(import.meta.dirname, '../../..');

export type FrozenCase = {
  caseId: string;
  run: Run;
  pair: ProfilePair;
  finding: Finding;
  bundle: EvidenceBundle;
  bundleSha256: string;
  /** The bundle built now differs from the one hashed at freeze time (the bundle builder changed). */
  bundleChanged: boolean;
  readImage: (id: string) => Promise<Buffer>;
};

type CaseFile = {
  caseId: string;
  runId: string;
  findingId: string;
  task: string;
  bundleSha256: string;
  imageSha256: Record<string, string>;
  frozenAt: string;
};

const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
export const bundleHash = (bundle: EvidenceBundle) => sha256(JSON.stringify(bundle));

export const loadRun = (runDir: string): Run => migrateManifest(JSON.parse(readFileSync(join(runDir, 'manifest.json'), 'utf8')));

/** Demo runs store only a flow id; custom runs store the flow itself. */
export function taskOf(run: Run): string {
  if ('flow' in run.request) return run.request.flow.task;
  const flowFile = join(REPO_ROOT, 'fixtures/flows', `${run.request.flowId}.json`);
  return FlowSchema.parse(JSON.parse(readFileSync(flowFile, 'utf8'))).task;
}

export const buildIdOf = (run: Run) => ('candidateBuild' in run.request ? run.request.candidateBuild : 'custom');

export function contextOf(run: Run, finding: Finding): { pair: ProfilePair; bundle: EvidenceBundle } {
  const pair = run.pairs.find((p) => p.profileId === finding.profileId);
  if (!pair?.baseline || !pair.candidate) throw new Error(`Run ${run.id}: no executed pair for finding ${finding.id}`);
  return { pair, bundle: buildEvidenceBundle(run, pair, finding.stepId, taskOf(run)) };
}

const runDirs = (runsDir: string) =>
  readdirSync(runsDir).sort().map((name) => join(runsDir, name)).filter((dir) => existsSync(join(dir, 'manifest.json')));

/**
 * Freezes every finding in the runs under `runsDir` (optionally only `runIds`)
 * into `setDir`. Refuses an existing set: a frozen set is never rewritten.
 */
export function freezeFindings(runsDir: string, setDir: string, runIds?: string[], keep: (run: Run, finding: Finding) => boolean = () => true): { caseId: string; dir: string }[] {
  if (existsSync(setDir)) throw new Error(`${setDir} already exists; freeze into a new set instead of rewriting a frozen one.`);
  const frozen: { caseId: string; dir: string }[] = [];
  const used = new Set<string>();
  for (const runDir of runDirs(runsDir)) {
    const run = loadRun(runDir);
    if (runIds && !runIds.includes(run.id)) continue;
    for (const finding of run.findings.filter((f) => keep(run, f))) {
      const { bundle } = contextOf(run, finding);
      let caseId = `${buildIdOf(run)}-${finding.profileId}-${finding.stepId}`;
      for (let n = 2; used.has(caseId); n += 1) caseId = `${buildIdOf(run)}-${finding.profileId}-${finding.stepId}-${n}`;
      used.add(caseId);

      const dir = join(setDir, caseId);
      mkdirSync(join(dir, 'artifacts'), { recursive: true });
      cpSync(join(runDir, 'manifest.json'), join(dir, 'manifest.json'));
      const imageSha256: Record<string, string> = {};
      for (const id of bundle.imageIds) {
        const png = readFileSync(join(runDir, 'artifacts', `${id}.png`));
        writeFileSync(join(dir, 'artifacts', `${id}.png`), png);
        imageSha256[id] = sha256(png);
      }
      const meta: CaseFile = {
        caseId, runId: run.id, findingId: finding.id, task: bundle.task,
        bundleSha256: bundleHash(bundle), imageSha256, frozenAt: new Date().toISOString(),
      };
      writeFileSync(join(dir, 'case.json'), `${JSON.stringify(meta, null, 2)}\n`);
      frozen.push({ caseId, dir });
    }
  }
  return frozen;
}

export function loadFrozenSet(setDir: string): FrozenCase[] {
  return readdirSync(setDir).sort().filter((name) => existsSync(join(setDir, name, 'case.json'))).map((name) => {
    const dir = join(setDir, name);
    const meta = JSON.parse(readFileSync(join(dir, 'case.json'), 'utf8')) as CaseFile;
    const images = new Map<string, Buffer>();
    for (const [id, expected] of Object.entries(meta.imageSha256)) {
      const png = readFileSync(join(dir, 'artifacts', `${id}.png`));
      if (sha256(png) !== expected) throw new Error(`Case ${meta.caseId}: image ${id} does not match its frozen hash`);
      images.set(id, png);
    }
    const run = loadRun(dir);
    const finding = run.findings.find((f) => f.id === meta.findingId);
    if (!finding) throw new Error(`Case ${meta.caseId}: finding ${meta.findingId} is not in the frozen manifest`);
    const pair = run.pairs.find((p) => p.profileId === finding.profileId)!;
    const bundle = buildEvidenceBundle(run, pair, finding.stepId, meta.task);
    const now = bundleHash(bundle);
    return {
      caseId: meta.caseId, run, pair, finding, bundle, bundleSha256: now, bundleChanged: now !== meta.bundleSha256,
      readImage: async (id: string) => {
        const png = images.get(id);
        if (!png) throw new Error(`Case ${meta.caseId}: image ${id} was not frozen`);
        return png;
      },
    };
  });
}
