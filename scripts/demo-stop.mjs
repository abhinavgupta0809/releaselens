// Stops any process listening on the prototype ports. Only for recovering
// from a dev:prototype that was killed without a chance to clean up.
import { execFileSync } from 'node:child_process';

for (const port of [3000, 3001, 4100, 4101, 4200, ...Array.from({ length: 12 }, (_, i) => 4208 + i)]) {
  let pids = [];
  try {
    pids = execFileSync('lsof', ['-t', `-iTCP:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' }).split('\n').filter(Boolean);
  } catch {
    // nothing listening
  }
  for (const pid of pids) process.kill(Number(pid), 'SIGTERM');
  console.log(`port ${port}: ${pids.length ? `stopped ${pids.join(', ')}` : 'free'}`);
}
