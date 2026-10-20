// Starts the whole Phase 0 prototype on loopback and waits until each part is ready:
// baseline store :4100, candidate store :4101, API :3001, web UI :3000.
import { spawn } from 'node:child_process';
import { waitFor } from './lib/wait-for.mjs';

const services = [
  { name: 'baseline-store', args: ['--filter', '@releaselens/demo-store', 'start'], env: { STORE_ROLE: 'baseline', PORT: '4100' }, ready: 'http://127.0.0.1:4100/__fixture/health' },
  { name: 'candidate-store', args: ['--filter', '@releaselens/demo-store', 'start'], env: { STORE_ROLE: 'candidate', PORT: '4101' }, ready: 'http://127.0.0.1:4101/__fixture/health' },
  { name: 'api', args: ['--filter', '@releaselens/api', 'start'], env: {}, ready: 'http://127.0.0.1:3001/health/ready' },
  { name: 'web', args: ['--filter', '@releaselens/web', 'dev'], env: {}, ready: 'http://127.0.0.1:3000/' },
];

const children = [];
let stopping = false;

// Each service runs in its own process group (pnpm plus the tsx/vite process
// under it). Stopping signals each group, never this script's own group, so
// whatever launched the script is left alone. If this script is killed with
// SIGKILL the services cannot be stopped; run `pnpm demo:stop` in that case.
function stopAll(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      // already gone
    }
  }
  setTimeout(() => process.exit(code), 1_000);
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

for (const svc of services) {
  const child = spawn('pnpm', svc.args, { env: { ...process.env, ...svc.env }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  children.push(child);
  const prefix = (chunk) => chunk.toString().split('\n').filter(Boolean).map((l) => `[${svc.name}] ${l}`).join('\n');
  // After shutdown starts, pnpm reports each terminated child as a failed run; that is expected, not an error.
  child.stdout.on('data', (c) => stopping || console.log(prefix(c)));
  child.stderr.on('data', (c) => stopping || console.error(prefix(c)));
  child.on('exit', (code, signal) => {
    if (stopping) return;
    console.error(`[${svc.name}] exited (${signal ?? code}); stopping the prototype.`);
    stopAll(code || 1);
  });
}

try {
  for (const svc of services) await waitFor(svc.ready);
  console.log(`
ReleaseLens prototype is ready (local, single user, loopback only):
  Web UI           http://127.0.0.1:3000
  API              http://127.0.0.1:3001  (health: /health/ready)
  Baseline store   http://127.0.0.1:4100
  Candidate store  http://127.0.0.1:4101
Press Ctrl-C to stop everything.`);
} catch (err) {
  console.error(`Startup failed: ${err.message}`);
  stopAll(1);
}
