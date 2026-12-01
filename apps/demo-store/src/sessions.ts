import { randomUUID } from 'node:crypto';

export const SESSION_COOKIE = 'rl_fixture_session';

export const PRODUCTS = [
  { id: 'canvas-bag', name: 'Canvas Bag', priceCents: 2400 },
  { id: 'ceramic-mug', name: 'Ceramic Mug', priceCents: 1200 },
] as const;
export type Product = (typeof PRODUCTS)[number];

export const DOCTORS = [
  { id: 'rivera', name: 'Dr. Rivera', specialty: 'General practice' },
  { id: 'okafor', name: 'Dr. Okafor', specialty: 'Physical therapy' },
] as const;
export const SLOTS = [
  { id: '0900', label: '9:00 AM' },
  { id: '1030', label: '10:30 AM' },
  { id: '1415', label: '2:15 PM' },
] as const;
export const findDoctor = (id: unknown) => DOCTORS.find((d) => d.id === id);
export const findSlot = (id: unknown) => SLOTS.find((s) => s.id === id);

export type Session = {
  clinic: { doctorId: string | null; slotId: string | null; details: { fullName: string; phone: string } | null; booked: boolean };
  event: { details: { fullName: string; email: string } | null; reserved: boolean };
  cart: Map<string, number>;
  shipping: { fullName: string; address: string } | null;
  orderNumber: string | null;
  /** Orders placed since the cart last had something in it. */
  orders: string[];
};

// In-memory, per-session fixture state. Each run side gets its own session,
// so a baseline cart or order is never visible to the candidate.
export class SessionStore {
  private sessions = new Map<string, Session>();
  private orders = 0;

  create(): string {
    const id = randomUUID();
    this.sessions.set(id, {
      cart: new Map(), shipping: null, orderNumber: null, orders: [],
      clinic: { doctorId: null, slotId: null, details: null, booked: false },
      event: { details: null, reserved: false },
    });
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
