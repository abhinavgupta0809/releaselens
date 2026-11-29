// One row per scored try, shared by the model runner, scorer and judge.
import type { CallRow } from './calls';

export type TryRow = CallRow & { vendor: string; attempts: number; servedByRequestedModel: true };
export type InfraRow = { model: string; caseId: string; repeat: number; attempt: number; error: string; at: string };

/** A refusal or a cut-off answer is the model's own outcome; everything else that errors is infrastructure. */
export const isModelOutcome = (error: string | null) => error === null || /declined the request|truncated/.test(error);
