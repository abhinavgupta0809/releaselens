import formbody from '@fastify/formbody';
import type { BuildId } from '@releaselens/contracts';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { BUILDS, isBuildId } from './builds';
import { cartPage, checkoutPage, confirmationPage, productsPage, reviewPage } from './pages';
import { findProduct, SESSION_COOKIE, type Session, SessionStore } from './sessions';

export type StoreOptions = { role: 'baseline' | 'candidate'; initialBuild: BuildId };

/** The store is a local test fixture: it always binds to loopback. Only the port is configurable. */
export function storeListenOptions(env: Record<string, string | undefined>): { host: '127.0.0.1'; port: number } {
  const defaultPort = env.STORE_ROLE === 'candidate' ? 4101 : 4100;
  return { host: '127.0.0.1', port: Number(env.PORT ?? defaultPort) };
}

const readCookie = (req: FastifyRequest, name: string): string | undefined => {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return undefined;
};

export function buildStoreServer(opts: StoreOptions): FastifyInstance {
  const app = Fastify({ logger: false });
  app.register(formbody);

  const sessions = new SessionStore();
  let build: BuildId = opts.role === 'baseline' ? 'baseline' : opts.initialBuild;

  // Find the caller's session or start a new one (manual browsing works
  // without the API creating a session first).
  const session = (req: FastifyRequest, reply: FastifyReply): Session => {
    const existing = sessions.get(readCookie(req, SESSION_COOKIE));
    if (existing) return existing;
    const id = sessions.create();
    reply.header('set-cookie', `${SESSION_COOKIE}=${id}; Path=/; HttpOnly; SameSite=Lax`);
    return sessions.get(id)!;
  };
  const html = (reply: FastifyReply, body: string) => reply.type('text/html; charset=utf-8').send(body);
  const config = () => BUILDS[build];

  app.get('/', (_req, reply) => reply.redirect('/products', 302));
  app.get('/products', (req, reply) => html(reply, productsPage(config(), session(req, reply))));

  app.post('/cart/items', (req, reply) => {
    const s = session(req, reply);
    const product = findProduct((req.body as Record<string, unknown> | undefined)?.productId);
    if (!product) return reply.code(400).send('Unknown product');
    s.cart.set(product.id, (s.cart.get(product.id) ?? 0) + 1);
    return reply.redirect('/products', 303);
  });

  app.get('/cart', (req, reply) => html(reply, cartPage(config(), session(req, reply))));

  app.get('/checkout', (req, reply) => {
    const s = session(req, reply);
    if (s.cart.size === 0) return reply.redirect('/cart', 302);
    return html(reply, checkoutPage(config(), s));
  });

  app.post('/checkout/review', (req, reply) => {
    const s = session(req, reply);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const fullName = String(body.fullName ?? '').trim();
    const address = String(body.address ?? '').trim();
    if (!fullName || !address) return reply.redirect('/checkout', 303);
    s.shipping = { fullName, address };
    return reply.redirect('/review', 303);
  });

  app.get('/review', (req, reply) => {
    const s = session(req, reply);
    if (s.cart.size === 0) return reply.redirect('/cart', 302);
    if (!s.shipping) return reply.redirect('/checkout', 302);
    return html(reply, reviewPage(config(), s));
  });

  app.post('/orders', (req, reply) => {
    const s = session(req, reply);
    if (s.cart.size === 0 || !s.shipping) return reply.redirect('/cart', 303);
    s.orderNumber = sessions.nextOrderNumber();
    s.cart.clear();
    return reply.redirect('/confirmation', 303);
  });

  app.get('/confirmation', (req, reply) => {
    const s = session(req, reply);
    if (!s.orderNumber) return reply.redirect('/products', 302);
    return html(reply, confirmationPage(config(), s));
  });

  // Test-only fixture control. Bound to loopback by main.ts.
  app.get('/__fixture/health', () => ({ ok: true, role: opts.role, build }));
  app.get('/__fixture/build', () => ({ build }));
  app.put('/__fixture/build', (req, reply) => {
    if (opts.role === 'baseline') return reply.code(409).send({ error: { code: 'baseline_locked', message: 'The baseline instance always serves the baseline build.' } });
    const requested = (req.body as Record<string, unknown> | undefined)?.build;
    if (!isBuildId(requested) || requested === 'baseline') {
      return reply.code(400).send({ error: { code: 'unknown_build', message: 'Unknown candidate build.' } });
    }
    build = requested;
    return { build };
  });
  app.post('/__fixture/sessions', () => ({ sessionId: sessions.create(), cookieName: SESSION_COOKIE }));
  app.post('/__fixture/reset', () => ({ cleared: sessions.reset() }));

  return app;
}
