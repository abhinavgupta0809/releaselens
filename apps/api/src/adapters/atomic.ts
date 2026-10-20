import { randomBytes } from 'node:crypto';
import { rename, writeFile } from 'node:fs/promises';

// Write to a sibling temp file, then rename over the target, so a reader or
// a crash never sees a half-written manifest.
export async function writeJsonAtomic(path: string, value: unknown): Promise<void> {
  const tmp = `${path}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`);
  await rename(tmp, path);
}
