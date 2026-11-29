import formbody from '@fastify/formbody';
import { type BuildId, type ScenarioId, scenarioOfBuild } from '@releaselens/contracts';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { BUILDS, isBuildId } from './builds';
import { clinicDetails, clinicDone, clinicHome, clinicReview, clinicTimes } from './clinic';
import { eventDone, eventHome, eventRegister, eventReview } from './event';
import { cartPage, checkoutPage, confirmationPage, productsPage, reviewPage } from './pages';
import { findDoctor, findProduct, findSlot, SESSION_COOKIE, type Session, SessionStore } from './sessions';

export type StoreOptions = {
  role: 'baseline' | 'candidate';
  initialBuild: BuildId;
  /**
   * Set on the preview instances people click around in (decision 0013). Cookies ignore ports, so each instance needs its
   * own cookie name or the old and new previews would steal each other's session. A preview's build never changes.
   */
  preview?: { cookieName: string };
};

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
  const cookieName = opts.preview?.cookieName ?? SESSION_COOKIE;
  let build: BuildId = opts.role === 'baseline' ? 'baseline' : opts.initialBuild;

  // Find the caller's session or start a new one (manual browsing works
  // without the API creating a session first).
  const session = (req: FastifyRequest, reply: FastifyReply): Session => {
    const existing = sessions.get(readCookie(req, cookieName));
    if (existing) return existing;
    const id = sessions.create();
    reply.header('set-cookie', `${cookieName}=${id}; Path=/; HttpOnly; SameSite=Lax`);
    return sessions.get(id)!;
  };
  const html = (reply: FastifyReply, body: string) => reply.type('text/html; charset=utf-8').send(body);
  // A build changes only its own app; the other two serve the baseline.
  const configFor = (app: ScenarioId) => BUILDS[build !== 'baseline' && scenarioOfBuild(build).id === app ? build : 'baseline'];
  const config = () => configFor('shop');
  const field = (req: FastifyRequest, name: string) => String((req.body as Record<string, unknown> | undefined)?.[name] ?? '').trim();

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

  app.get('/clinic', (req, reply) => {
    session(req, reply);
    return html(reply, clinicHome(configFor('clinic')));
  });
  app.post('/clinic/doctor', (req, reply) => {
    const doctor = findDoctor(field(req, 'doctorId'));
    if (!doctor) return reply.code(400).send('Unknown doctor');
    session(req, reply).clinic.doctorId = doctor.id;
    return reply.redirect('/clinic/times', 303);
  });
  app.get('/clinic/times', (req, reply) => {
    const s = session(req, reply);
    return s.clinic.doctorId ? html(reply, clinicTimes(configFor('clinic'), s)) : reply.redirect('/clinic', 302);
  });
  app.post('/clinic/slot', (req, reply) => {
    const s = session(req, reply);
    const slot = findSlot(field(req, 'slotId'));
    if (!slot) return reply.code(400).send('Unknown time');
    s.clinic.slotId = slot.id;
    return reply.redirect('/clinic/details', 303);
  });
  app.get('/clinic/details', (req, reply) => {
    const s = session(req, reply);
    return s.clinic.slotId ? html(reply, clinicDetails(configFor('clinic'))) : reply.redirect('/clinic', 302);
  });
  app.post('/clinic/details', (req, reply) => {
    const s = session(req, reply);
    const details = { fullName: field(req, 'fullName'), phone: field(req, 'phone') };
    if (!details.fullName || !details.phone) return reply.redirect('/clinic/details', 303);
    s.clinic.details = details;
    return reply.redirect('/clinic/review', 303);
  });
  const clinicReady = (s: Session) => s.clinic.doctorId && s.clinic.slotId && s.clinic.details;
  app.get('/clinic/review', (req, reply) => {
    const s = session(req, reply);
    return clinicReady(s) ? html(reply, clinicReview(configFor('clinic'), s)) : reply.redirect('/clinic', 302);
  });
  app.post('/clinic/book', (req, reply) => {
    const s = session(req, reply);
    if (!clinicReady(s)) return reply.redirect('/clinic', 303);
    s.clinic = { doctorId: null, slotId: null, details: null, booked: true };
    return reply.redirect('/clinic/done', 303);
  });
  app.get('/clinic/done', (req, reply) =>
    (session(req, reply).clinic.booked ? html(reply, clinicDone(configFor('clinic'))) : reply.redirect('/clinic', 302)));

  app.get('/event', (req, reply) => {
    session(req, reply);
    return html(reply, eventHome(configFor('event')));
  });
  app.get('/event/register', (req, reply) => {
    session(req, reply);
    return html(reply, eventRegister(configFor('event')));
  });
  app.post('/event/details', (req, reply) => {
    const s = session(req, reply);
    const details = { fullName: field(req, 'fullName'), email: field(req, 'email') };
    if (!details.fullName || !details.email) return reply.redirect('/event/register', 303);
    s.event.details = details;
    return reply.redirect('/event/review', 303);
  });
  app.get('/event/review', (req, reply) => {
    const s = session(req, reply);
    return s.event.details ? html(reply, eventReview(configFor('event'), s)) : reply.redirect('/event', 302);
  });
  app.post('/event/reserve', (req, reply) => {
    const s = session(req, reply);
    if (!s.event.details) return reply.redirect('/event', 303);
    s.event = { details: null, reserved: true };
    return reply.redirect('/event/done', 303);
  });
  app.get('/event/done', (req, reply) =>
    (session(req, reply).event.reserved ? html(reply, eventDone(configFor('event'))) : reply.redirect('/event', 302)));

  // Test-only fixture control. Bound to loopback by main.ts.
  app.get('/__fixture/health', () => ({ ok: true, role: opts.role, build }));
  app.get('/__fixture/build', () => ({ build }));
  app.put('/__fixture/build', (req, reply) => {
    if (opts.preview) return reply.code(409).send({ error: { code: 'preview_locked', message: 'A preview always serves the build it was started with.' } });
    if (opts.role === 'baseline') return reply.code(409).send({ error: { code: 'baseline_locked', message: 'The baseline instance always serves the baseline build.' } });
    const requested = (req.body as Record<string, unknown> | undefined)?.build;
    if (!isBuildId(requested) || requested === 'baseline') {
      return reply.code(400).send({ error: { code: 'unknown_build', message: 'Unknown candidate build.' } });
    }
    build = requested;
    return { build };
  });
  app.post('/__fixture/sessions', () => ({ sessionId: sessions.create(), cookieName }));
  // "Start over" in the preview: a fresh session, then the app's first page. Local paths only.
  app.get<{ Querystring: { to?: string } }>('/__preview/restart', (req, reply) => {
    if (!opts.preview) return reply.code(404).send({ error: { code: 'not_found', message: 'Not found.' } });
    const to = req.query.to ?? '/';
    if (!/^\/[a-z/-]*$/.test(to) || to.startsWith('//')) return reply.code(400).send({ error: { code: 'bad_path', message: 'Local paths only.' } });
    reply.header('set-cookie', `${cookieName}=${sessions.create()}; Path=/; HttpOnly; SameSite=Lax`);
    return reply.redirect(to, 302);
  });
  app.post('/__fixture/reset', () => ({ cleared: sessions.reset() }));

  return app;
}
