import { buildStoreServer, storeListenOptions } from './server';

const role = process.env.STORE_ROLE === 'candidate' ? 'candidate' : 'baseline';
const { host, port } = storeListenOptions(process.env);

const app = buildStoreServer({ role, initialBuild: role === 'candidate' ? 'cand-01' : 'baseline' });
await app.listen({ host, port });
console.log(`demo-store (${role}) listening on http://${host}:${port}`);
