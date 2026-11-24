import type {
  DraftProblem, TestCaseDraft, TestCaseSummary, TestCaseVersion, TestCaseView,
} from '@releaselens/contracts';

/** A failed test case request; problems are the server's plain-English validation results, when it sent any. */
export class TestCaseRequestError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly problems: DraftProblem[]) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: init?.body ? { 'content-type': 'application/json' } : undefined });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string; problems?: DraftProblem[] } } | null;
    throw new TestCaseRequestError(
      res.status, body?.error?.code ?? 'http_error', body?.error?.message ?? `Request failed with HTTP ${res.status}`, body?.error?.problems ?? [],
    );
  }
  return (await res.json()) as T;
}

const base = '/api/v1/test-cases';
const enc = encodeURIComponent;

export const testCaseApi = {
  list: () => request<{ testCases: TestCaseSummary[] }>(base).then((r) => r.testCases),
  get: (id: string) => request<TestCaseView>(`${base}/${enc(id)}`),
  getVersion: (id: string, version: number) => request<TestCaseVersion>(`${base}/${enc(id)}/versions/${version}`),
  create: (draft: TestCaseDraft) => request<TestCaseVersion>(base, { method: 'POST', body: JSON.stringify({ draft }) }),
  saveVersion: (id: string, basedOnVersion: number, draft: TestCaseDraft) =>
    request<TestCaseVersion>(`${base}/${enc(id)}/versions`, { method: 'POST', body: JSON.stringify({ basedOnVersion, draft }) }),
};

/** Where "Run against old vs new" goes: the comparison page with this version selected. */
export const runLink = (id: string, version: number) => `/?testCase=${enc(id)}&version=${version}`;
