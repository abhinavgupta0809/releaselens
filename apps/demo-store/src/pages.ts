import type { BuildConfig } from './builds';
import { escapeHtml, finalControl, page } from './controls';
import { cartLines, PRODUCTS, type Session } from './sessions';

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

const itemCount = (session: Session) => [...session.cart.values()].reduce((a, b) => a + b, 0);

const layout = (build: BuildConfig, session: Session, title: string, content: string): string =>
  page(build, {
    title,
    site: 'Demo Store',
    header: `<a class="brand" href="/products">${build.treeOnlyChanges ? '<span aria-hidden="true">Demo Store</span>' : 'Demo Store'}</a><nav><a href="/cart">View cart</a> <span>(${itemCount(session)} in cart)</span></nav>`,
    content,
  });

const ART: Record<string, string> = {
  'canvas-bag': '<svg viewBox="0 0 200 120" aria-hidden="true"><path d="M60 45h80l8 60H52z" fill="#b08968"/><path d="M78 45c0-34 44-34 44 0" fill="none" stroke="#7f5539" stroke-width="6"/></svg>',
  'ceramic-mug': '<svg viewBox="0 0 200 120" aria-hidden="true"><rect x="66" y="30" width="60" height="68" rx="8" fill="#6d8a96"/><path d="M126 46c28 0 28 36 0 36" fill="none" stroke="#6d8a96" stroke-width="9"/></svg>',
};

export function productsPage(build: BuildConfig, session: Session): string {
  const items = PRODUCTS.map(
    (p) => `<article class="product">${ART[p.id] ?? ''}
<h2>${p.name}</h2>
<p class="price">${money(p.priceCents)}</p>
<form method="post" action="/cart/items"><input type="hidden" name="productId" value="${p.id}"><button type="submit" aria-label="Add ${p.name} to cart">Add to cart</button></form>
</article>`,
  ).join('\n');
  return layout(build, session, 'Products', `<h1>Products</h1>\n<div class="grid">\n${items}\n</div>`);
}

function linesHtml(session: Session, asDivs = false): string {
  const lines = cartLines(session);
  const total = lines.reduce((sum, l) => sum + l.product.priceCents * l.quantity, 0);
  const line = (l: (typeof lines)[number]) => `${l.product.name} × ${l.quantity} — ${money(l.product.priceCents * l.quantity)}`;
  const list = asDivs
    ? `<div class="summary-lines">${lines.map((l) => `<div>${line(l)}</div>`).join('')}</div>`
    : `<ul>${lines.map((l) => `<li>${line(l)}</li>`).join('')}</ul>`;
  return `${list}
<p>Total: <strong>${money(total)}</strong></p>`;
}

export function cartPage(build: BuildConfig, session: Session): string {
  const body = session.cart.size === 0
    ? '<p>Your cart is empty.</p>'
    : `<section class="summary">${linesHtml(session)}</section>
<form method="get" action="/checkout"><button type="submit">Checkout</button></form>`;
  return layout(build, session, 'Your cart', `<h1>Your cart</h1>\n${body}`);
}

export function checkoutPage(build: BuildConfig, session: Session): string {
  return layout(build, session, 'Shipping details', `<h1>Shipping details</h1>
<form method="post" action="/checkout/review">
<label for="fullName">Full name</label>
<input id="fullName" name="fullName" autocomplete="name" required>
<label for="address">Address</label>
<input id="address" name="address" autocomplete="street-address" required>
<button type="submit">Review order</button>
</form>`);
}

export function reviewPage(build: BuildConfig, session: Session): string {
  const shipping = session.shipping!;
  const disabled = build.disableFinal && session.cart.size > 0;
  return layout(build, session, 'Review your order', `<h1>Review your order</h1>
<section class="summary">
${linesHtml(session, build.treeOnlyChanges)}
<p>Ship to: ${escapeHtml(shipping.fullName)}, ${escapeHtml(shipping.address)}</p>
</section>
<form method="post" action="/orders">${finalControl(build, 'Place order', disabled)}</form>`);
}

export function confirmationPage(build: BuildConfig, session: Session): string {
  return layout(build, session, 'Order confirmed', `<h1>Order confirmed</h1>
<p>Order number ${escapeHtml(session.orderNumber ?? '')}. This is a simulated order; nothing was charged.</p>
<p><a href="/products">Continue shopping</a></p>`);
}
