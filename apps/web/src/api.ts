import type { CreateRunInput, OptionsView, Review, ReviewInput, Run, RunView } from '@releaselens/contracts';

export class ApiRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: init?.body ? { 'content-type': 'application/json' } : undefined,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new ApiRequestError(res.status, body?.error?.message ?? `Request failed with HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export const api = {
  getOptions: () => request<OptionsView>('/api/v1/options'),
  createRun: (input: CreateRunInput) =>
    request<{ runId: string }>('/api/v1/projects/demo/runs', { method: 'POST', body: JSON.stringify(input) }),
  getRun: (id: string) => request<RunView>(`/api/v1/runs/${encodeURIComponent(id)}`),
  listRuns: () => request<{ runs: Run[] }>('/api/v1/runs'),
  listAllRuns: () => request<{ runs: Run[] }>('/api/v1/runs?all=1'),
  cancelRun: (id: string) => request<{ runId: string }>(`/api/v1/runs/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: '{}' }),
  resetDemo: (input: { results: boolean }) =>
    request<{ sessionsCleared: number; storesReached: number; archivedRuns: number; archive: string | null }>('/api/v1/demo/reset', { method: 'POST', body: JSON.stringify(input) }),
  saveReview: (findingId: string, input: ReviewInput) =>
    request<Review>(`/api/v1/findings/${encodeURIComponent(findingId)}/reviews`, { method: 'POST', body: JSON.stringify(input) }),
};

export const artifactUrl = (id: string) => `/api/v1/artifacts/${encodeURIComponent(id)}/download`;
