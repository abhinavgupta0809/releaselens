// Freezes the decision 0012 cases: one finding per build, under the one profile named here.
// Names builds and profiles only; it reads no labels.
import { existsSync, mkdtempSync, readdirSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildIdOf, freezeFindings } from './lib/cases';

// demo-v1 (29 Nov): the first nine. demo-v2 (1 Dec, decision 0017): eight of them on the redesigned apps (not cand-15, the same hidden button as cand-08), cand-16 zoomed, plus the two new releases.
const CASES: Record<string, string> = {
  'cand-08': 'small_screen', 'cand-09': 'keyboard', 'cand-11': 'pointer_cancel',
  'cand-12': 'standard', 'cand-13': 'keyboard',
  'cand-16': 'zoom300', 'cand-17': 'pointer_cancel', 'cand-19': 'keyboard',
  'cand-20': 'zoom400', 'cand-21': 'double_press',
};
const [out, ...dirs] = process.argv.slice(2);
if (!out || dirs.length === 0) throw new Error('Usage: freeze-demo.ts <set dir> <detect dir...>');
// The same build may have run under different checks in different directories; take the run that has this finding.
const hasFinding = (runDir: string, profile: string) =>
  (JSON.parse(readFileSync(join(runDir, 'manifest.json'), 'utf8')) as { findings: { profileId: string }[] }).findings.some((f) => f.profileId === profile);
const gather = mkdtempSync(join(tmpdir(), 'rl-freeze-'));
for (const dir of dirs.map((d) => resolve(d))) {
  for (const line of readFileSync(join(dir, 'cells.jsonl'), 'utf8').split('\n').filter(Boolean)) {
    const { runId, build, repeat } = JSON.parse(line) as { runId: string; build: string; repeat: number };
    if (repeat === 1 && CASES[build] && existsSync(join(dir, 'runs', runId)) && hasFinding(join(dir, 'runs', runId), CASES[build]!)) symlinkSync(join(dir, 'runs', runId), join(gather, runId));
  }
}
if (readdirSync(gather).length !== Object.keys(CASES).length) throw new Error(`Expected ${Object.keys(CASES).length} runs, found ${readdirSync(gather).length}.`);
const frozen = freezeFindings(gather, resolve(out), undefined, (run, f) => CASES[buildIdOf(run)] === f.profileId);
for (const c of frozen) console.log(c.caseId);
console.log(`Froze ${frozen.length} cases.`);
