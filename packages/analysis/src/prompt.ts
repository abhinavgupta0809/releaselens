import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CAPTURE_LIMITATIONS } from './capture-limitations';
import type { EvidenceBundle } from './evidence';

export const PROMPT_VERSION = 'finding-analysis/v4';
const PROMPT_DIR = resolve(import.meta.dirname, '../../../prompts', PROMPT_VERSION);


const fill = (template: string, values: Record<string, string>) =>
  template.replace(/{{(\w+)}}/g, (_, key: string) => {
    if (!(key in values)) throw new Error(`Prompt placeholder ${key} has no value`);
    return values[key]!;
  });

export type RenderedPrompt = {
  system: string;
  user: string;
  promptVersion: string;
  /** Short label shown to the model → real evidence ID. Saved with the call so output can be translated later. */
  aliases: Record<string, string>;
};

/**
 * v4 = v3 plus the output limits stated in the prompt (the schema enforced them,
 * the prompt never said them; 2 of 12 v3 outputs had 7 observations).
 * v3 lists evidence by short label (O1… observations, S1… screenshots).
 * Long IDs like `obs:att_…:submit` were mis-copied by the model in the
 * first live batch (eval/results/2026-11-24-live-dev-v1).
 */
export function evidenceAliases(bundle: EvidenceBundle): Record<string, string> {
  const aliases: Record<string, string> = {};
  bundle.items.filter((i) => i.kind === 'observation').forEach((i, n) => { aliases[`O${n + 1}`] = i.id; });
  bundle.items.filter((i) => i.kind === 'screenshot').forEach((i, n) => { aliases[`S${n + 1}`] = i.id; });
  return aliases;
}

/** Replaces cited labels with real IDs. Anything that isn't a known label is kept as written, so the validator rejects it. */
export function resolveAliases(raw: unknown, aliases: Record<string, string>): unknown {
  if (Array.isArray(raw)) return raw.map((x) => resolveAliases(x, aliases));
  if (raw === null || typeof raw !== 'object') return raw;
  return Object.fromEntries(Object.entries(raw).map(([key, value]) => [
    key,
    (key === 'evidenceIds' || key === 'codeEvidenceIds') && Array.isArray(value)
      ? value.map((id) => (typeof id === 'string' && Object.hasOwn(aliases, id) ? aliases[id] : id))
      : resolveAliases(value, aliases),
  ]));
}

export function renderPrompt(bundle: EvidenceBundle, flowHash: string): RenderedPrompt {
  const system = readFileSync(resolve(PROMPT_DIR, 'system.txt'), 'utf8');
  const template = readFileSync(resolve(PROMPT_DIR, 'user.txt'), 'utf8');
  const aliases = evidenceAliases(bundle);
  const labelOf = new Map(Object.entries(aliases).map(([label, id]) => [id, label]));
  const lines = (kind: 'observation' | 'screenshot') =>
    bundle.items.filter((i) => i.kind === kind).map((i) => `\n- [${labelOf.get(i.id)}] ${i.text}`).join('');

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
  return { system, user, promptVersion: PROMPT_VERSION, aliases };
}
