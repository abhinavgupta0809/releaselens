import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { FileSpendLedger } from '../src/adapters/file-spend-ledger';

test('spend accumulates across ledger instances and is append-only', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rl-spend-'));
  expect(await new FileSpendLedger(dir).spentUsd()).toBe(0);
  const entry = { model: 'claude-haiku-5-5', inputTokens: 10_000, outputTokens: 1_000, costUsd: 0.0015, at: 't' };
  await new FileSpendLedger(dir).record(entry);
  await new FileSpendLedger(dir).record({ ...entry, costUsd: 0.0025 });
  expect(await new FileSpendLedger(dir).spentUsd()).toBeCloseTo(0.004, 10);
  expect(readFileSync(join(dir, 'ai-spend.jsonl'), 'utf8').trim().split('\n')).toHaveLength(2);
});
