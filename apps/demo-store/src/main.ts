import { buildStoreServer } from './server';

const role = process.env.STORE_ROLE === 'candidate' ? 'candidate' : 'baseline';
const port = Number(process.env.PORT ?? (role === 'candidate' ? 4101 : 4100));
const host = process.env.HOST ?? '127.0.0.1';

const app = buildStoreServer({ role, initialBuild: role === 'candidate' ? 'cand-01' : 'baseline' });
await app.listen({ host, port });
console.log(`demo-store (${role}) listening on http://${host}:${port}`);
