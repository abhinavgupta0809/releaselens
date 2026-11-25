// Re-scores saved real model output with the current validator (BUILD_PLAN
// §10.1 replay mode, EVALUATION_PLAN §9.3). Makes no model calls.
// Usage: pnpm eval:replay-validation [dataDir]   (default: data)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildEvidenceBundle, lintClaims, validateAnalysis } from '@releaselens/analysis';
import { AnalysisResponseSchema, FlowSchema, RunSchema, type Run } from '@releaselens/contracts';

const REPO_ROOT = resolve(import.meta.dirname, '..');
const dataDir = resolve(REPO_ROOT, process.argv[2] ?? 'data');
const runsDir = join(dataDir, 'runs');
if (!existsSync(runsDir)) throw new Error(`No runs directory at ${runsDir}`);

// Demo runs store only a flow id; custom runs store the flow itself.
const taskOf = (run: Run) =>
  'flow' in run.request
    ? run.request.flow.task
    : FlowSchema.parse(JSON.parse(readFileSync(join(REPO_ROOT, 'fixtures/flows', `${run.request.flowId}.json`), 'utf8'))).task;

type Row = { runId: string; findingId: string; promptVersion: string; savedOk: boolean; nowOk: boolean; claimFlags: string[] };
const rows: Row[] = [];
for (const runId of readdirSync(runsDir).sort()) {
  const callsDir = join(runsDir, runId, 'model-calls');
  if (!existsSync(callsDir)) continue;
  const run = RunSchema.parse(JSON.parse(readFileSync(join(runsDir, runId, 'manifest.json'), 'utf8')));
  for (const file of readdirSync(callsDir).sort()) {
    const record = JSON.parse(readFileSync(join(callsDir, file), 'utf8')) as { raw: unknown; error: string | null; validation: string[]; promptVersion: string };
    if (record.error !== null) continue; // no output to score
    const findingId = file.replace(/\.json$/, '');
    const finding = run.findings.find((f) => f.id === findingId);
    const pair = finding && run.pairs.find((p) => p.profileId === finding.profileId);
    if (!finding || !pair) continue;
    const bundle = buildEvidenceBundle(run, pair, finding.stepId, taskOf(run));
    const parsed = AnalysisResponseSchema.safeParse(record.raw);
    const result = validateAnalysis(record.raw, { bundle, stepId: finding.stepId, profileId: pair.profileId });
    rows.push({
      runId, findingId, promptVersion: record.promptVersion,
      savedOk: record.validation.length === 0, nowOk: result.ok,
      claimFlags: parsed.success ? lintClaims(parsed.data, bundle) : [],
    });
  }
}

for (const r of rows) console.log(JSON.stringify(r));
const count = (p: (r: Row) => boolean) => rows.filter(p).length;
console.log(
  `\n${rows.length} saved outputs · passed when saved ${count((r) => r.savedOk)} · pass now ${count((r) => r.nowOk)} · ` +
    `newly rejected ${count((r) => r.savedOk && !r.nowOk)} · with claim flags ${count((r) => r.claimFlags.length > 0)}`,
);
