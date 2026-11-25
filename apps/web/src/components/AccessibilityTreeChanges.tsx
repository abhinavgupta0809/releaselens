import { describeTreeChange, diffAccessibilityTree } from '@releaselens/analysis/plain-english';
import type { ProfilePair, Run, StepObservation } from '@releaselens/contracts';
import { profileShort, runFlow } from '../labels';

// Decision 0010: what each version exposes to assistive technology at each
// checkpoint, old vs new. Evidence for the PM's decision, never pass or fail.

type Entry = { stepId: string; label: string; pair: ProfilePair; base: string; cand: string; truncated: boolean };

const treeAt = (steps: StepObservation[] | undefined, stepId: string) => steps?.find((s) => s.stepId === stepId)?.accessibilityTree;

function entries(run: Run): Entry[] {
  const flowSteps = runFlow(run)?.steps ?? [];
  // One entry per checkpoint: the standard pair when it has both trees, else the first pair that does.
  const pairs = [...run.pairs].sort((a, b) => Number(b.profileId === 'standard') - Number(a.profileId === 'standard'));
  const seen = new Set<string>();
  const out: Entry[] = [];
  for (const pair of pairs) {
    for (const step of pair.baseline?.steps ?? []) {
      const base = treeAt(pair.baseline?.steps, step.stepId);
      const cand = treeAt(pair.candidate?.steps, step.stepId);
      if (!base || !cand || seen.has(step.stepId)) continue;
      seen.add(step.stepId);
      const flowStep = flowSteps.find((s) => s.id === step.stepId);
      out.push({
        stepId: step.stepId, pair, base: base.snapshot, cand: cand.snapshot, truncated: base.truncated || cand.truncated,
        label: flowStep?.type === 'checkpoint' ? flowStep.label : step.stepId,
      });
    }
  }
  return out;
}

export function AccessibilityTreeChanges({ run }: { run: Run }) {
  const list = entries(run);
  if (list.length === 0) return null;
  return (
    <section className="report-section" aria-labelledby="a11y-tree-title">
      <h2 id="a11y-tree-title">What assistive technology is told</h2>
      <p className="section-lede">Evidence for your decision, not a pass or fail.</p>
      {list.map((e) => {
        const diff = diffAccessibilityTree(e.base, e.cand);
        const text = describeTreeChange(diff, e.label);
        return (
          <article key={e.stepId} className="check-card" aria-label={`Accessibility tree at ${e.label}`}>
            <h3>{text.headline}</h3>
            {text.points.length > 0 && <ul>{text.points.map((p) => <li key={p}>{p}</li>)}</ul>}
            <p className="note">{text.caveat} Compared under {profileShort(e.pair.label)}.{e.truncated ? ' One of the snapshots was cut at 40,000 characters.' : ''}</p>
            {(diff.removed.length > 0 || diff.added.length > 0) && (
              <details>
                <summary>For engineers</summary>
                <pre className="raw-error">{[...diff.removed.map((l) => `- ${l}`), ...diff.added.map((l) => `+ ${l}`)].join('\n')}</pre>
              </details>
            )}
          </article>
        );
      })}
    </section>
  );
}
