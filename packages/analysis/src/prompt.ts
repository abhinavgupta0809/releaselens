import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { EvidenceBundle } from './evidence';

export const PROMPT_VERSION = 'finding-analysis/v1';
const PROMPT_DIR = resolve(import.meta.dirname, '../../../prompts', PROMPT_VERSION);

const CAPTURE_LIMITATIONS =
  'Viewport screenshots and recorded step results only. No DOM snapshot, accessibility tree, axe results, ' +
  'console log or Playwright trace is included in this prototype.';

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/{{(\w+)}}/g, (_, key: string) => {
    if (!(key in values)) throw new Error(`Prompt placeholder ${key} has no value`);
    return values[key]!;
  });

export function renderPrompt(bundle: EvidenceBundle, flowHash: string): { system: string; user: string; promptVersion: string } {
  const system = readFileSync(resolve(PROMPT_DIR, 'system.txt'), 'utf8');
  const template = readFileSync(resolve(PROMPT_DIR, 'user.txt'), 'utf8');
  const lines = (kind: 'observation' | 'screenshot') =>
    bundle.items.filter((i) => i.kind === kind).map((i) => `\n- [${i.id}] ${i.text}`).join('');

  const user = fill(template, {
    task_description: bundle.task,
    flow_hash: flowHash,
    verified_profile_description: bundle.profileLabel,
    baseline_outcome: bundle.baselineOutcome,
    candidate_outcome: bundle.candidateOutcome,
    compatibility_result:
      'Same flow version and profile on both sides, fresh isolated fixture session per side, observed build identity unchanged during each execution.',
    sanitized_structured_evidence: lines('observation'),
    image_evidence_ids_and_capture_metadata: lines('screenshot'),
    sanitized_diff_hunks_or_none: 'none',
    capture_limitations: CAPTURE_LIMITATIONS,
  });
  return { system, user, promptVersion: PROMPT_VERSION };
}
