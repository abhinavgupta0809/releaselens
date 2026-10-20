import { randomUUID } from 'node:crypto';

export const SESSION_COOKIE = 'rl_fixture_session';

export const PRODUCTS = [
  { id: 'canvas-bag', name: 'Canvas Bag', priceCents: 2400 },
  { id: 'ceramic-mug', name: 'Ceramic Mug', priceCents: 1200 },
] as const;
export type Product = (typeof PRODUCTS)[number];

export type Session = {
  cart: Map<string, number>;
  shipping: { fullName: string; address: string } | null;
  orderNumber: string | null;
};

// In-memory, per-session fixture state. Each run side gets its own session,
// so a baseline cart or order is never visible to the candidate.
export class SessionStore {
  private sessions = new Map<string, Session>();
  private orders = 0;

  create(): string {
    const id = randomUUID();
    this.sessions.set(id, { cart: new Map(), shipping: null, orderNumber: null });
    return id;
  }

  get(id: string | undefined): Session | undefined {
    return id ? this.sessions.get(id) : undefined;
  }

  nextOrderNumber(): string {
    this.orders += 1;
    return `DEMO-${String(this.orders).padStart(4, '0')}`;
  }

  reset(): number {
    const cleared = this.sessions.size;
    this.sessions.clear();
    this.orders = 0;
    return cleared;
  }
}

export const findProduct = (id: unknown): Product | undefined => PRODUCTS.find((p) => p.id === id);

export const cartLines = (session: Session) =>
  [...session.cart.entries()].flatMap(([id, quantity]) => {
    const product = findProduct(id);
    return product ? [{ product, quantity }] : [];
  });
