// Recounts the published numbers from the raw saved rows, by a second short route that shares no scoring code with
// publish.ts, and checks every file fingerprint. Costs nothing and calls no model.
//
//   pnpm eval:verify
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');
const rows = (p: string) => read(p).split('\n').filter(Boolean).map((l) => JSON.parse(l));
const published = JSON.parse(read('eval/published/summary.json'));
const set = JSON.parse(read('eval/published/eval-set.json'));
let bad = 0;
const check = (what: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad += 1;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${what}: ${JSON.stringify(got)}${ok ? '' : ` but published ${JSON.stringify(want)}`}`);
};

for (const f of set.files) check(`fingerprint of ${f.path}`, createHash('sha256').update(readFileSync(resolve(root, f.path))).digest('hex').slice(0, 12), f.sha256.slice(0, 12));

const truth = Object.fromEntries(JSON.parse(read('eval/ground-truth/p1-scenarios.json')).map((t: { build: string; expectedByProfile: Record<string, string> }) => [t.build, t.expectedByProfile]));
const own = { caught: 0, broken: 0, alarms: 0, fine: 0 };
for (const r of rows(`${published.detection.source}/cells.jsonl`)) {
  for (const [p, c] of Object.entries(r.cells as Record<string, { comparison: string }>)) {
    if (!published.detection.profiles.includes(p)) continue;
    const flagged = c.comparison === 'observed_regression';
    if (truth[r.build][p] === 'observed_regression') { own.broken += 1; own.caught += Number(flagged); } else { own.fine += 1; own.alarms += Number(flagged); }
  }
}
const t = published.detection.totals;
check('our own releases, every repeat', own, { caught: t.truePositive, broken: t.positives, alarms: t.falsePositive, fine: t.negatives });

for (const m of published.models.results.filter((x: { score: unknown }) => x.score)) {
  const mine = rows(`${published.models.source}/tries.jsonl`).filter((r) => r.model === m.model);
  check(`${m.model}: tries and withheld`, [mine.length, mine.filter((r) => r.status !== 'valid').length], [m.score.tries.length, m.score.withheld]);
}

if (published.unseen) {
  const labels = Object.fromEntries(JSON.parse(read('eval/unseen/labels.json')).map((l: { id: string; labels: Record<string, string> }) => [l.id, l.labels]));
  const second = Object.fromEntries(JSON.parse(read('eval/unseen/second-labels.json')).map((l: { id: string; labels: Record<string, string> }) => [l.id, l.labels]));
  const seen: Record<string, Set<string>> = {};
  for (const r of rows(`${published.unseen.source}/cells.jsonl`)) for (const [p, c] of Object.entries(r.cells as Record<string, { comparison: string }>)) (seen[`${r.release}|${p}`] ??= new Set()).add(c.comparison);
  const n = { broken: 0, caught: 0, fine: 0, alarms: 0 };
  for (const [key, said] of Object.entries(seen)) {
    const [id, p] = key.split('|') as [string, string];
    if (labels[id]![p] !== second[id]![p]) continue;
    const all = said.size === 1 ? [...said][0] : 'mixed';
    if (labels[id]![p] === 'broken') { n.broken += 1; n.caught += Number(all === 'observed_regression'); } else { n.fine += 1; n.alarms += Number(all === 'observed_regression'); }
  }
  const cells = published.unseen.rows.flatMap((r: { cells: { agreed: boolean; expected: boolean; verdict: string }[] }) => r.cells).filter((c: { agreed: boolean }) => c.agreed);
  const count = (f: (c: { expected: boolean; verdict: string }) => boolean) => cells.filter(f).length;
  check('unseen releases, agreed checks', n, { broken: count((c) => c.expected), caught: count((c) => c.expected && c.verdict === 'right'), fine: count((c) => !c.expected), alarms: count((c) => c.verdict === 'false_alarm') });
}
console.log(bad ? `\n${bad} did not match.` : '\nEverything matches.');
process.exit(bad ? 1 : 0);
