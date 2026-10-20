import { createHash } from 'node:crypto';
import type { Flow } from '@releaselens/contracts';

const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value).sort().map((k) => [k, canonical((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
};

export const flowHash = (flow: Flow): string =>
  createHash('sha256').update(JSON.stringify(canonical(flow))).digest('hex');
