import { createHash, randomUUID } from 'node:crypto';
import { appendFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { type ArtifactRef, ArtifactRefSchema } from '@releaselens/contracts';
import { pngSize } from '@releaselens/runner';
import type { ArtifactInput, ArtifactStore } from '../ports';

const ARTIFACT_ID = /^art_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Artifacts are addressed only by server-issued IDs. The file path is derived
// from the registered record, never from caller input.
export class LocalArtifactStore implements ArtifactStore {
  private readonly runsDir: string;
  private readonly index = new Map<string, { ref: ArtifactRef; path: string }>();
  private readonly ready: Promise<void>;

  constructor(dataDir: string) {
    this.runsDir = join(dataDir, 'runs');
    this.ready = this.load();
  }

  private async load(): Promise<void> {
    await mkdir(this.runsDir, { recursive: true });
    for (const runId of await readdir(this.runsDir)) {
      let text: string;
      try {
        text = await readFile(join(this.runsDir, runId, 'artifacts', 'index.jsonl'), 'utf8');
      } catch {
        continue;
      }
      for (const line of text.split('\n').filter(Boolean)) {
        const ref = ArtifactRefSchema.parse(JSON.parse(line));
        this.index.set(ref.id, { ref, path: join(this.runsDir, runId, 'artifacts', `${ref.id}.png`) });
      }
    }
  }

  async put(input: ArtifactInput): Promise<ArtifactRef> {
    await this.ready;
    const dir = join(this.runsDir, input.runId, 'artifacts');
    await mkdir(dir, { recursive: true });
    const { width, height } = pngSize(input.png);
    const ref: ArtifactRef = {
      id: `art_${randomUUID()}`,
      runId: input.runId,
      kind: 'screenshot',
      side: input.side,
      stepId: input.stepId,
      profileId: input.profileId,
      stage: input.stage,
      sha256: createHash('sha256').update(input.png).digest('hex'),
      width,
      height,
      contentType: 'image/png',
      createdAt: new Date().toISOString(),
    };
    const path = join(dir, `${ref.id}.png`);
    await writeFile(path, input.png);
    await appendFile(join(dir, 'index.jsonl'), `${JSON.stringify(ref)}\n`);
    this.index.set(ref.id, { ref, path });
    return ref;
  }

  async get(id: string): Promise<{ ref: ArtifactRef; bytes: Buffer } | null> {
    await this.ready;
    if (!ARTIFACT_ID.test(id)) return null;
    const entry = this.index.get(id);
    if (!entry) return null;
    try {
      return { ref: entry.ref, bytes: await readFile(entry.path) };
    } catch {
      return null;
    }
  }
}
