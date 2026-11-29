// A blind labelling page for two teammates (decision 0012 §6): 25 saved answers with their evidence,
// no model names, no judge verdicts, no ground truth. Each rater downloads a file of verdicts.
//
//   pnpm tsx eval/scripts/label-sheet.ts --results eval/results/<name> --set eval/cases/demo-v1 --out .eval-data/label-sheet.html
//   pnpm tsx eval/scripts/label-sheet.ts --results eval/results/<name> --import downloaded.json
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { ModelCallRecord } from '@releaselens/analysis';
import { loadFrozenSet } from './lib/cases';
import { claimsOf } from './lib/judge-claims';
import type { TryRow } from './lib/tries';

const { values } = parseArgs({ options: { results: { type: 'string' }, set: { type: 'string' }, out: { type: 'string' }, import: { type: 'string' } } });
if (!values.results) throw new Error('--results is required');
const dir = resolve(values.results);
const hash = (s: string) => createHash('sha256').update(`rl-labels-v1|${s}`).digest('hex');
const rows = readFileSync(join(dir, 'tries.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as TryRow);
const keyOf = (r: TryRow) => `answer|${r.model}|${r.caseId}|${r.repeat}`;
// A fixed pseudo-random order, so both raters see the same 25 answers and the choice can't be steered.
const chosen = [...rows].sort((a, b) => hash(keyOf(a)).localeCompare(hash(keyOf(b)))).slice(0, 25);

if (values.import) {
  const { rater, verdicts } = JSON.parse(readFileSync(resolve(values.import), 'utf8')) as { rater: string; verdicts: Record<string, boolean> };
  const byId = new Map(chosen.map((r) => [hash(keyOf(r)).slice(0, 12), keyOf(r)]));
  const out = Object.entries(verdicts).map(([id, supported]) => {
    const key = byId.get(id);
    if (!key) throw new Error(`Unknown answer id ${id}`);
    return JSON.stringify({ key, rater, supported });
  });
  appendFileSync(join(dir, 'human-labels.jsonl'), `${out.join('\n')}\n`);
  console.log(`Imported ${out.length} labels from ${rater}.`);
  process.exit(0);
}
if (!values.set || !values.out) throw new Error('--set and --out are required to build the sheet');
const cases = new Map(loadFrozenSet(resolve(values.set)).map((c) => [c.caseId, c]));
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const items = await Promise.all(chosen.map(async (r, i) => {
  const record = JSON.parse(readFileSync(join(dir, 'records', `${r.model}__${r.caseId}__${r.repeat}.json`), 'utf8')) as ModelCallRecord;
  const c = cases.get(r.caseId)!;
  const labels = new Map(Object.entries(record.evidenceAliases ?? {}).map(([l, id]) => [id, l]));
  const shots = await Promise.all(c.bundle.imageIds.map(async (id) => `<figure><img src="data:image/png;base64,${(await c.readImage(id)).toString('base64')}" alt=""><figcaption>${labels.get(id) ?? ''}</figcaption></figure>`));
  const id = hash(keyOf(r)).slice(0, 12);
  return `<section><h2>Answer ${i + 1} of ${chosen.length}</h2><div class="shots">${shots.join('')}</div><details><summary>Recorded facts</summary><pre>${esc(record.user)}</pre></details>
<ul>${claimsOf(record.raw).map((x) => `<li><b>${x.id}</b>: ${esc(x.text)}</li>`).join('') || '<li><i>No usable answer</i></li>'}</ul>
<fieldset><legend>Is the answer supported? Choose No if anything is contradicted, or the title or impact goes beyond the evidence.</legend>
<label><input type="radio" name="${id}" value="yes"> Yes</label> <label><input type="radio" name="${id}" value="no"> No</label></fieldset></section>`;
}));
writeFileSync(resolve(values.out), `<!doctype html><html lang="en"><meta charset="utf-8"><title>Label answers</title><style>body{font:16px/1.5 system-ui;max-width:1000px;margin:24px auto;padding:0 16px}section{border-top:1px solid #ccc;padding:16px 0}.shots{display:flex;gap:8px;flex-wrap:wrap}.shots img{max-height:260px;border:1px solid #ccc}figure{margin:0}pre{white-space:pre-wrap}</style>
<h1>Label 25 AI answers</h1><p>Work alone. You are checking the answer against the evidence shown, not whether you like the writing.</p><label>Your initials <input id="rater"></label>
${items.join('\n')}<button id="save">Download my labels</button><p id="msg" role="status"></p>
<script>document.getElementById('save').onclick=()=>{const v={};document.querySelectorAll('input[type=radio]:checked').forEach(i=>v[i.name]=i.value==='yes');const rater=document.getElementById('rater').value.trim();const n=Object.keys(v).length;if(!rater||n<${chosen.length}){document.getElementById('msg').textContent='Add your initials and answer every one ('+n+' of ${chosen.length} done).';return}const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({rater,verdicts:v})],{type:'application/json'}));a.download='labels-'+rater+'.json';a.click()}</script></html>`);
console.log(`Wrote ${values.out} with ${chosen.length} answers.`);
