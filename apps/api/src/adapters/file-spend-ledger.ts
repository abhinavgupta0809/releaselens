import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { SpendEntry, SpendLedger } from '@releaselens/analysis';

/** Append-only record of estimated model spend at data/ai-spend.jsonl. Survives restarts and `demo:reset`. */
export class FileSpendLedger implements SpendLedger {
  private readonly path: string;

  constructor(private readonly dataDir: string) {
    this.path = join(dataDir, 'ai-spend.jsonl');
  }

  async spentUsd(): Promise<number> {
    let text: string;
    try {
      text = await readFile(this.path, 'utf8');
    } catch {
      return 0;
    }
    return text.split('\n').filter(Boolean).reduce((sum, line) => sum + (JSON.parse(line) as SpendEntry).costUsd, 0);
  }

  async record(entry: SpendEntry): Promise<void> {
    await mkdir(this.dataDir, { recursive: true });
    await appendFile(this.path, `${JSON.stringify(entry)}\n`);
  }
}
