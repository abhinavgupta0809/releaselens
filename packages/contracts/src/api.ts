import type { CandidateBuildId, ProfileId, ProfileVerification } from './enums';
import type { Review } from './review';
import type { Run } from './run';

export type RunView = { run: Run; reviews: Review[] };

export type OptionsView = {
  builds: { id: CandidateBuildId; label: string }[];
  profiles: { id: ProfileId; label: string; verification: ProfileVerification }[];
};

export type ApiError = { error: { code: string; message: string } };
