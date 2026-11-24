import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { link, mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  type Flow, FlowSchema, type TestCaseDraft, TestCaseIdSchema, type TestCaseSummary, type TestCaseVersion,
  TestCaseVersionSchema, type TestCaseView,
} from '@releaselens/contracts';
import { flowHash } from '@releaselens/runner';
import { TestCaseError, type TestCaseRepository } from '../test-case-ports';

const VERSION_FILE = /^v([1-9][0-9]{0,5})\.json$/;
const now = () => new Date().toISOString();
/** Ids the web app uses as routes (/test-cases/new). */
const RESERVED_IDS = new Set(['new']);

/** Built-in test cases: the example flows in fixtures/flows, read-only, version 1. Invalid files fail loudly. */
export function loadBuiltinFlows(dir: string): Flow[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => FlowSchema.parse(JSON.parse(readFileSync(join(dir, f), 'utf8'))));
}

/** "checkout-v1" -> "checkout"; the built-in's version stays 1. */
const builtinId = (flow: Flow) => flow.id.replace(/-v\d+$/, '');

export const slugify = (name: string): string =>
  name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'test-case';

const summarize = (view: TestCaseView): TestCaseSummary => {
  const latest = view.versions[view.versions.length - 1]!;
  return {
    id: view.id, source: view.source, name: latest.flow.name, task: latest.flow.task,
    latestVersion: latest.version, stepCount: latest.flow.steps.length, updatedAt: latest.createdAt,
  };
};

/**
 * File layout: <dataDir>/test-cases/<id>/v<n>.json, one file per version.
 * A version file is written to a temp file and then hard-linked into place,
 * which fails if the target exists: a saved version can never be overwritten,
 * even by a second process.
 */
export class FileTestCaseRepository implements TestCaseRepository {
  private readonly dir: string;
  private readonly builtins: Map<string, TestCaseView>;
  private writer: Promise<unknown> = Promise.resolve();

  constructor(dataDir: string, builtinFlows: Flow[]) {
    this.dir = join(dataDir, 'test-cases');
    this.builtins = new Map(builtinFlows.map((flow) => {
      const id = builtinId(flow);
      const version: TestCaseVersion = { schemaVersion: 1, testCaseId: id, version: 1, flow, flowHash: flowHash(flow), createdAt: null };
      return [id, { id, source: 'builtin', versions: [version] }];
    }));
  }

  /** One write at a time in this process; the hard-link step guards across processes. */
  private serialize<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.writer.then(fn, fn);
    this.writer = next.catch(() => undefined);
    return next;
  }

  private async readSaved(id: string): Promise<TestCaseView | null> {
    if (!TestCaseIdSchema.safeParse(id).success || this.builtins.has(id)) return null;
    let files: string[];
    try {
      files = await readdir(join(this.dir, id));
    } catch {
      return null;
    }
    const versions: TestCaseVersion[] = [];
    for (const f of files) {
      const m = VERSION_FILE.exec(f);
      if (!m) continue;
      const parsed = TestCaseVersionSchema.parse(JSON.parse(await readFile(join(this.dir, id, f), 'utf8')));
      if (parsed.testCaseId !== id || parsed.version !== Number(m[1])) {
        throw new Error(`Test case file ${id}/${f} does not match its location.`);
      }
      versions.push(parsed);
    }
    if (versions.length === 0) return null;
    versions.sort((a, b) => a.version - b.version);
    return { id, source: 'saved', versions };
  }

  async list(): Promise<TestCaseSummary[]> {
    await mkdir(this.dir, { recursive: true });
    const saved: TestCaseSummary[] = [];
    for (const id of await readdir(this.dir)) {
      try {
        const view = await this.readSaved(id);
        if (view) saved.push(summarize(view));
      } catch {
        // An unreadable test case is skipped in the list and reported by get().
      }
    }
    saved.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
    return [...saved, ...[...this.builtins.values()].map(summarize)];
  }

  async get(id: string): Promise<TestCaseView | null> {
    return this.builtins.get(id) ?? this.readSaved(id);
  }

  async getVersion(id: string, version: number): Promise<TestCaseVersion | null> {
    return (await this.get(id))?.versions.find((v) => v.version === version) ?? null;
  }

  private async writeVersion(id: string, version: number, draft: TestCaseDraft): Promise<TestCaseVersion> {
    const flow = FlowSchema.parse({ schemaVersion: 1, id: `${id}-v${version}`, ...draft });
    const record = TestCaseVersionSchema.parse({
      schemaVersion: 1, testCaseId: id, version, flow, flowHash: flowHash(flow), createdAt: now(),
    });
    const target = join(this.dir, id, `v${version}.json`);
    const tmp = `${target}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
    await writeFile(tmp, `${JSON.stringify(record, null, 2)}\n`);
    try {
      await link(tmp, target);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'EEXIST') {
        throw new TestCaseError('version_conflict', `Version ${version} of this test case was saved by someone else. Reload to see it.`);
      }
      throw e;
    } finally {
      await unlink(tmp).catch(() => undefined);
    }
    return record;
  }

  create(draft: TestCaseDraft): Promise<TestCaseVersion> {
    return this.serialize(async () => {
      await mkdir(this.dir, { recursive: true });
      const base = slugify(draft.name);
      for (let n = 1; n < 1000; n += 1) {
        const id = n === 1 ? base : `${base}-${n}`;
        if (this.builtins.has(id) || RESERVED_IDS.has(id)) continue;
        try {
          await mkdir(join(this.dir, id)); // exclusive claim on the id
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code === 'EEXIST') continue;
          throw e;
        }
        return this.writeVersion(id, 1, draft);
      }
      throw new Error('Could not find a free test case id.');
    });
  }

  saveVersion(id: string, basedOnVersion: number, draft: TestCaseDraft): Promise<TestCaseVersion> {
    return this.serialize(async () => {
      if (this.builtins.has(id)) {
        throw new TestCaseError('read_only', 'Built-in test cases cannot be changed. Make a copy and edit the copy.');
      }
      const view = await this.readSaved(id);
      if (!view) throw new TestCaseError('not_found', 'Test case not found.');
      const latest = view.versions[view.versions.length - 1]!.version;
      if (basedOnVersion !== latest) {
        throw new TestCaseError('version_conflict', `You edited version ${basedOnVersion}, but version ${latest} is now the latest. Reload to see it before saving.`);
      }
      return this.writeVersion(id, latest + 1, draft);
    });
  }
}
