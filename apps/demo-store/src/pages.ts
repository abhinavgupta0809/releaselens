import { PRODUCT_ART, SHELF_ART } from './art';
import type { BuildConfig } from './builds';
import { escapeHtml, finish, page, progress } from './controls';
import { cartLines, PRODUCTS, type Session } from './sessions';

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const itemCount = (session: Session) => [...session.cart.values()].reduce((a, b) => a + b, 0);
const total = (session: Session) => cartLines(session).reduce((sum, l) => sum + l.product.priceCents * l.quantity, 0);
const STEPS = ['Cart', 'Address', 'Review'];
const steps = (build: BuildConfig, now: number) => (build.look === 'redesign' ? progress('Checkout steps', STEPS, now) : '');

const layout = (build: BuildConfig, session: Session, screen: string, title: string, content: string): string =>
  page(build, {
    app: 'shop', screen, title, site: 'Marlow Goods',
    header: `${build.look === 'refresh' ? '<p class="strip">Free shipping on every order this week</p>' : ''}<a class="brand" href="/products">${build.treeOnlyChanges ? '<span aria-hidden="true">Marlow Goods</span>' : 'Marlow Goods'}</a><nav><a href="/cart">View cart</a> <span class="count">(${itemCount(session)} in cart)</span></nav>`,
    content,
  });

const BLURB: Record<string, string> = { 'canvas-bag': 'Heavy cotton, leather tab', 'ceramic-mug': 'Stoneware, 350 ml' };
const SOON = [{ art: 'blanket', name: 'Wool Blanket' }, { art: 'lamp', name: 'Desk Lamp' }];

export function productsPage(build: BuildConfig, session: Session): string {
  const items = PRODUCTS.map(
    (p) => `<article class="product">${PRODUCT_ART[p.id] ?? ''}
<div class="about"><h2>${p.name}</h2>
<p class="blurb">${BLURB[p.id] ?? ''}</p>
<p class="price">${money(p.priceCents)}</p>
<form method="post" action="/cart/items"><input type="hidden" name="productId" value="${p.id}"><button type="submit" aria-label="Add ${p.name} to cart">Add to cart</button></form></div>
</article>`,
  ).join('\n');
  const soon = SOON.map((p) => `<article class="product soon">${PRODUCT_ART[p.art]}<div class="about"><h2>${p.name}</h2><p class="blurb">Back in stock soon</p></div></article>`).join('\n');
  const intro = build.look === 'redesign'
    ? `<section class="hero" aria-label="New season"><div><h1>Carry less,<br>keep it longer.</h1><p class="lede">Bags and tableware made to be repaired, not replaced.</p></div>${SHELF_ART}</section>`
    : '<h1>Products</h1>\n<p class="lede">Everyday things, made well.</p>';
  return layout(build, session, 'start', 'Products', `${intro}\n<div class="grid">\n${items}\n${soon}\n</div>`);
}

function linesHtml(build: BuildConfig, session: Session, asDivs = false): string {
  const line = (l: ReturnType<typeof cartLines>[number]) => `${l.product.name} × ${l.quantity} — ${money(l.product.priceCents * l.quantity)}`;
  const list = asDivs
    ? `<div class="summary-lines">${cartLines(session).map((l) => `<div>${line(l)}</div>`).join('')}</div>`
    : `<ul class="lines">${cartLines(session).map((l) => `<li>${PRODUCT_ART[l.product.id] ?? ''}<span>${line(l)}</span></li>`).join('')}</ul>`;
  return `${list}
<p class="total">Total: <strong>${money(total(session))}</strong></p>`;
}

/** The redesign keeps what you're buying beside every checkout screen. */
const aside = (build: BuildConfig, session: Session) =>
  build.look === 'redesign' ? `<aside class="summary order" aria-label="Order summary"><h2>Your order</h2>${linesHtml(build, session)}<p class="perk">Free shipping, 30-day returns</p></aside>` : '';

export function cartPage(build: BuildConfig, session: Session): string {
  const body = session.cart.size === 0
    ? '<p>Your cart is empty.</p>'
    : `<section class="summary">${linesHtml(build, session)}</section>
<form method="get" action="/checkout"><button type="submit">Checkout</button></form>`;
  if (build.look === 'redesign') {
    return layout(build, session, 'cart', 'Your cart', `<div class="behind" aria-hidden="true">${SHELF_ART}</div>\n<section class="drawer" aria-label="Cart">${steps(build, 0)}<h1>Your cart</h1>\n${body}</section>`);
  }
  return layout(build, session, 'cart', 'Your cart', `<h1>Your cart</h1>\n${body}`);
}

export function checkoutPage(build: BuildConfig, session: Session): string {
  return layout(build, session, 'details', 'Shipping details', `${steps(build, 1)}<div class="columns"><div class="work"><h1>Shipping details</h1>
<form class="panel" method="post" action="/checkout/review">
<label for="fullName">Full name</label>
<input id="fullName" name="fullName" autocomplete="name" required>
<label for="address">Address</label>
<input id="address" name="address" autocomplete="street-address" required>
<button type="submit">Review order</button>
</form></div>${aside(build, session)}</div>`);
}

export function reviewPage(build: BuildConfig, session: Session): string {
  const shipping = session.shipping!;
  const disabled = build.disableFinal && session.cart.size > 0;
  const bar = build.look === 'redesign' ? `<p class="due">To pay <strong>${money(total(session))}</strong></p>` : '';
  return layout(build, session, 'review', 'Review your order', `${steps(build, 2)}<h1>Review your order</h1>
<section class="summary">
${linesHtml(build, session, build.treeOnlyChanges)}
<p class="ship">Ship to: ${escapeHtml(shipping.fullName)}, ${escapeHtml(shipping.address)}</p>
</section>
${finish(build, { action: '/orders', label: 'Place order', disabled, beside: bar })}`);
}

export function confirmationPage(build: BuildConfig, session: Session): string {
  return layout(build, session, 'done', 'Order confirmed', `<section class="thanks" aria-label="Receipt"><span class="tick" aria-hidden="true"></span><h1>Order confirmed</h1>
<p>${session.orders.length > 1 ? `<strong>${session.orders.length} orders placed:</strong> ${session.orders.map(escapeHtml).join(' and ')}. These are simulated orders; nothing was charged.` : `Order number ${escapeHtml(session.orderNumber ?? '')}. This is a simulated order; nothing was charged.`}</p>
<p><a href="/products">Continue shopping</a></p></section>`);
}
