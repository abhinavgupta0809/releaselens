import { randomBytes, randomUUID } from 'node:crypto';
import { appendFile, mkdir, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  type ExecutionAttempt, type Review, type ReviewInput, ReviewSchema, type Run, RunSchema,
} from '@releaselens/contracts';
import type { CreateRun, RunPatch, RunRepository } from '../ports';
import { writeJsonAtomic } from './atomic';

export class UnsupportedManifestVersion extends Error {
  constructor(readonly version: unknown) {
    super(`Unsupported run manifest schemaVersion: ${String(version)}`);
  }
}

/** Versioned manifest migration. Only v1 exists; anything else is refused, not coerced. */
export function migrateManifest(raw: unknown): Run {
  const version = (raw as { schemaVersion?: unknown } | null)?.schemaVersion;
  if (version !== 1) throw new UnsupportedManifestVersion(version);
  return RunSchema.parse(raw);
}

const ACTIVE = new Set<Run['status']>(['queued', 'waiting_for_deployment', 'running', 'cancelling']);
const now = () => new Date().toISOString();

export class FileRunRepository implements RunRepository {
  private readonly runsDir: string;
  private readonly writers = new Map<string, Promise<unknown>>();
  private readonly findingIndex = new Map<string, string>();
  private readonly ready: Promise<void>;

  constructor(dataDir: string) {
    this.runsDir = join(dataDir, 'runs');
    this.ready = this.loadIndex();
  }

  /** After the run files were moved aside: drop what was remembered about them. */
  forgetRuns(): void {
    this.findingIndex.clear();
    this.writers.clear();
  }

  private manifestPath(id: string) {
    return join(this.runsDir, id, 'manifest.json');
  }

  private async loadIndex(): Promise<void> {
    await mkdir(this.runsDir, { recursive: true });
    for (const id of await readdir(this.runsDir)) {
      try {
        this.indexFindings(await this.read(id));
      } catch {
        // Unreadable or future-version manifests are skipped here and reported by get().
      }
    }
  }

  private indexFindings(run: Run | null) {
    for (const f of run?.findings ?? []) this.findingIndex.set(f.id, run!.id);
  }

  private async read(id: string): Promise<Run | null> {
    if (!/^run_[a-z0-9_]+$/.test(id)) return null;
    let text: string;
    try {
      text = await readFile(this.manifestPath(id), 'utf8');
    } catch {
      return null;
    }
    return migrateManifest(JSON.parse(text));
  }

  // One writer chain per run: every mutation of that run is applied in order.
  private serialize<T>(id: string, task: () => Promise<T>): Promise<T> {
    const next = (this.writers.get(id) ?? Promise.resolve()).then(task, task);
    this.writers.set(id, next.catch(() => undefined));
    return next;
  }

  async create(input: CreateRun): Promise<Run> {
    await this.ready;
    const id = `run_${Date.now().toString(36)}_${randomBytes(3).toString('hex')}`;
    const timestamp = now();
    const run: Run = {
      schemaVersion: 1,
      id,
      projectId: 'demo',
      source: 'live',
      status: 'queued',
      stage: 'queued',
      progress: { completedExecutions: 0, totalExecutions: input.pairs.filter((p) => p.verification !== 'unsupported').length * 2 },
      createdAt: timestamp,
      updatedAt: timestamp,
      request: input.request,
      pairs: input.pairs,
      artifacts: [],
      findings: [],
      error: null,
    };
    await mkdir(join(this.runsDir, id, 'artifacts'), { recursive: true });
    await this.serialize(id, () => writeJsonAtomic(this.manifestPath(id), run));
    return run;
  }

  async get(id: string): Promise<Run | null> {
    await this.ready;
    return this.read(id);
  }

  async list(): Promise<Run[]> {
    await this.ready;
    const runs: Run[] = [];
    for (const id of await readdir(this.runsDir)) {
      const run = await this.read(id).catch(() => null);
      if (run) runs.push(run);
    }
    return runs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async update(id: string, patch: RunPatch): Promise<Run> {
    await this.ready;
    return this.serialize(id, async () => {
      const current = await this.read(id);
      if (!current) throw new Error(`Run ${id} not found`);
      const next = RunSchema.parse({ ...patch(current), id, updatedAt: now() });
      await writeJsonAtomic(this.manifestPath(id), next);
      this.indexFindings(next);
      return next;
    });
  }

  async appendReview(runId: string, findingId: string, input: ReviewInput): Promise<Review> {
    await this.ready;
    return this.serialize(runId, async () => {
      const previous = (await this.listReviews(runId)).filter((r) => r.findingId === findingId);
      const review: Review = {
        id: `rev_${randomUUID()}`,
        findingId,
        runId,
        revision: previous.length + 1,
        disposition: input.disposition,
        action: input.action,
        note: input.note,
        createdAt: now(),
      };
      await appendFile(join(this.runsDir, runId, 'reviews.jsonl'), `${JSON.stringify(review)}\n`);
      return review;
    });
  }

  async listReviews(runId: string): Promise<Review[]> {
    let text: string;
    try {
      text = await readFile(join(this.runsDir, runId, 'reviews.jsonl'), 'utf8');
    } catch {
      return [];
    }
    return text.split('\n').filter(Boolean).map((line) => ReviewSchema.parse(JSON.parse(line)));
  }

  async findRunIdByFindingId(findingId: string): Promise<string | null> {
    await this.ready;
    return this.findingIndex.get(findingId) ?? null;
  }

  // After an API restart, in-process jobs are gone. Say so instead of
  // leaving runs spinning or pretending they completed.
  async recoverInterrupted(): Promise<string[]> {
    const affected: string[] = [];
    for (const run of await this.list()) {
      if (!ACTIVE.has(run.status)) continue;
      affected.push(run.id);
      await this.update(run.id, (r) => {
        const interrupt = (a: ExecutionAttempt | null): ExecutionAttempt | null => {
          if (!a || a.finishedAt !== null) return a;
          return {
            ...a, status: 'infrastructure_error', outcome: 'inconclusive', finishedAt: now(),
            error: { code: 'interrupted', message: 'The API restarted while this execution was in progress.' },
          };
        };
        const pairs = r.pairs.map((p) => ({ ...p, baseline: interrupt(p.baseline), candidate: interrupt(p.candidate) }));
        const findings = r.findings.map((f) =>
          f.explanation.status === 'pending'
            ? { ...f, explanation: { ...f.explanation, provenance: 'unavailable' as const, status: 'unavailable' as const, unavailableReason: 'interrupted' } }
            : f);
        return {
          ...r,
          pairs,
          findings,
          status: pairs.some((p) => p.comparison !== null) ? 'partial' : 'failed',
          stage: 'finished',
          error: { code: 'interrupted', message: 'The API restarted while this run was in progress.' },
        };
      });
    }
    return affected;
  }
}
