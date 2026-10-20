// Restores synthetic fixture state for a demo. Run data is kept unless
// --delete-runs is passed. The AI spend ledger is never touched.
import { readdir, rm } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dataDir = (() => {
  const d = process.env.RL_DATA_DIR ?? 'data';
  return isAbsolute(d) ? d : resolve(root, d);
})();

async function call(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(3_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

for (const [name, origin] of [['baseline store', 'http://127.0.0.1:4100'], ['candidate store', 'http://127.0.0.1:4101']]) {
  try {
    const { cleared } = await call('POST', `${origin}/__fixture/reset`);
    console.log(`${name}: cleared ${cleared} fixture session(s)`);
  } catch (err) {
    console.log(`${name}: not running (${err.cause?.code ?? err.message}); its in-memory state resets when it starts`);
  }
}
try {
  await call('PUT', 'http://127.0.0.1:4101/__fixture/build', { build: 'cand-01' });
  console.log('candidate store: build reset to cand-01');
} catch {
  // reported above
}

if (process.argv.includes('--delete-runs')) {
  const runsDir = join(dataDir, 'runs');
  const runs = await readdir(runsDir).catch(() => []);
  await Promise.all(runs.map((r) => rm(join(runsDir, r), { recursive: true, force: true })));
  console.log(`deleted ${runs.length} run(s) from ${runsDir}`);
} else {
  console.log(`run data in ${join(dataDir, 'runs')} kept (pass --delete-runs to remove it)`);
}
