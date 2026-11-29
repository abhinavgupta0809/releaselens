import { SCENARIOS } from '@releaselens/contracts';
import { buildStoreServer } from './server';

// The prototypes people use by hand (decision 0013): one instance per version, loopback only, separate from the two
// stores the runner tests, so clicking around can never change a test run. Port = base for the live version, base + n for cand-n.
const base = Number(process.env.PREVIEW_PORT ?? 4200);
const start = (port: number, build: Parameters<typeof buildStoreServer>[0]['initialBuild']) =>
  buildStoreServer({ role: build === 'baseline' ? 'baseline' : 'candidate', initialBuild: build, preview: { cookieName: `rl_preview_${build.replace('-', '_')}` } })
    .listen({ host: '127.0.0.1', port });

for (const build of SCENARIOS.flatMap((s) => s.builds.map((b) => b.id))) await start(base + Number(build.slice('cand-'.length)), build);
await start(base, 'baseline');
console.log(`demo-store previews listening on http://127.0.0.1:${base} (live) and ${base + 8}-${base + 19} (next releases)`);
