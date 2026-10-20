import type {
  ArtifactRef, CaptureStage, ProfileId, ProfilePair, Review, ReviewInput, Run, Side,
} from '@releaselens/contracts';

// Phase 0 ports (PROTOTYPE_OCT22 §3). Local adapters implement them now;
// PostgreSQL, object storage and a durable queue replace them later.

export type CreateRun = { request: Run['request']; pairs: ProfilePair[] };

/** Applied by the run's single serialized writer; receives the latest manifest. */
export type RunPatch = (current: Run) => Run;

export interface RunRepository {
  create(input: CreateRun): Promise<Run>;
  get(id: string): Promise<Run | null>;
  list(): Promise<Run[]>;
  update(id: string, patch: RunPatch): Promise<Run>;
  appendReview(runId: string, findingId: string, input: ReviewInput): Promise<Review>;
  listReviews(runId: string): Promise<Review[]>;
  findRunIdByFindingId(findingId: string): Promise<string | null>;
  recoverInterrupted(): Promise<string[]>;
}

export type ArtifactInput = {
  runId: string;
  side: Side;
  stepId: string;
  profileId: ProfileId;
  stage: CaptureStage;
  png: Buffer;
};

export interface ArtifactStore {
  put(input: ArtifactInput): Promise<ArtifactRef>;
  get(id: string): Promise<{ ref: ArtifactRef; bytes: Buffer } | null>;
}

export type JobHandler = (runId: string, signal: AbortSignal) => Promise<void>;

export interface JobDispatcher {
  enqueue(runId: string): Promise<void>;
  cancel(runId: string): Promise<'aborted' | 'dequeued' | 'not_found'>;
}
