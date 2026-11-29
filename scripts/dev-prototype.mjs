// Starts the whole Phase 0 prototype on loopback and waits until each part is ready:
// baseline store :4100, candidate store :4101, API :3001, web UI :3000.
import { spawn } from 'node:child_process';
import { waitFor } from './lib/wait-for.mjs';

// Every port can be moved (for example so tests don't collide with a running demo); hosts cannot.
const port = (name, fallback) => String(Number(process.env[name] ?? fallback));
const P = {
  web: port('WEB_PORT', 3000), api: port('API_PORT', 3001), baseline: port('BASELINE_PORT', 4100), candidate: port('CANDIDATE_PORT', 4101), preview: port('PREVIEW_PORT', 4200),
};

const services = [
  { name: 'baseline-store', args: ['--filter', '@releaselens/demo-store', 'start'], env: { STORE_ROLE: 'baseline', PORT: P.baseline }, ready: `http://127.0.0.1:${P.baseline}/__fixture/health` },
  { name: 'candidate-store', args: ['--filter', '@releaselens/demo-store', 'start'], env: { STORE_ROLE: 'candidate', PORT: P.candidate }, ready: `http://127.0.0.1:${P.candidate}/__fixture/health` },
  { name: 'previews', args: ['--filter', '@releaselens/demo-store', 'preview'], env: { PREVIEW_PORT: P.preview }, ready: `http://127.0.0.1:${P.preview}/__fixture/health` },
  { name: 'api', args: ['--filter', '@releaselens/api', 'start'], env: { API_PORT: P.api, BASELINE_PORT: P.baseline, CANDIDATE_PORT: P.candidate }, ready: `http://127.0.0.1:${P.api}/health/ready` },
  { name: 'web', args: ['--filter', '@releaselens/web', 'dev'], env: { WEB_PORT: P.web, API_PORT: P.api, VITE_PREVIEW_PORT: P.preview }, ready: `http://127.0.0.1:${P.web}/` },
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
  Open this        http://127.0.0.1:${P.web}
  API              http://127.0.0.1:${P.api}  (health: /health/ready)
  Stores under test http://127.0.0.1:${P.baseline} and ${P.candidate}
  Previews         http://127.0.0.1:${P.preview}
Press Ctrl-C to stop everything.`);
} catch (err) {
  console.error(`Startup failed: ${err.message}`);
  stopAll(1);
}
