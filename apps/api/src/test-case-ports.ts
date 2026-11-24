import type { TestCaseDraft, TestCaseSummary, TestCaseVersion, TestCaseView } from '@releaselens/contracts';

// Test case library port (P2-01). The local adapter is file-backed; a database
// adapter replaces it later, like RunRepository in ports.ts.

export type TestCaseErrorCode = 'not_found' | 'read_only' | 'version_conflict';

export class TestCaseError extends Error {
  constructor(readonly code: TestCaseErrorCode, message: string) {
    super(message);
  }
}

export interface TestCaseRepository {
  /** Saved test cases (newest first), then built-ins. */
  list(): Promise<TestCaseSummary[]>;
  get(id: string): Promise<TestCaseView | null>;
  getVersion(id: string, version: number): Promise<TestCaseVersion | null>;
  /** Creates a test case at version 1; the id is derived from the name. */
  create(draft: TestCaseDraft): Promise<TestCaseVersion>;
  /** Saves a new immutable version. Refuses built-ins and edits based on a stale version. */
  saveVersion(id: string, basedOnVersion: number, draft: TestCaseDraft): Promise<TestCaseVersion>;
}
