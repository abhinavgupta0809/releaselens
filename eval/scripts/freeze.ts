// Freezes real findings into an evaluation case set (EVALUATION_PLAN §9.3, EV-01).
// Usage: pnpm eval:freeze --runs <dir of run dirs> --out eval/cases/<set> [--only run_a,run_b]
// Freezing reads evidence only; it makes no model calls and never reads evaluator labels.
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { freezeFindings } from './lib/cases';

const { values } = parseArgs({ options: { runs: { type: 'string' }, out: { type: 'string' }, only: { type: 'string' } } });
if (!values.runs || !values.out) {
  console.error('Usage: pnpm eval:freeze --runs <dir of run dirs> --out eval/cases/<set> [--only run_a,run_b]');
  process.exit(2);
}
const frozen = freezeFindings(resolve(values.runs), resolve(values.out), values.only?.split(','));
for (const c of frozen) console.log(`${c.caseId}  ${c.dir}`);
console.log(`Froze ${frozen.length} cases into ${values.out}.`);
