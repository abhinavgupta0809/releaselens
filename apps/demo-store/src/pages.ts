import type { BuildConfig } from './builds';
import { cartLines, PRODUCTS, type Session } from './sessions';

const BASE_CSS = `
* { box-sizing: border-box; }
body { margin: 0; font-family: system-ui, sans-serif; color: #1d1d1f; background: #fafafa; }
.site-header { display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; align-items: center; padding: 12px 16px; background: #fff; border-bottom: 1px solid #ddd; }
.brand { font-weight: 700; color: inherit; text-decoration: none; }
main { max-width: 720px; margin: 0 auto; padding: 16px; }
.product, .summary { background: #fff; border: 1px solid #ddd; border-radius: 6px; padding: 12px; margin-bottom: 12px; }
form { margin: 8px 0; }
label { display: block; margin-top: 12px; font-weight: 600; }
input { width: 100%; max-width: 360px; padding: 8px; font-size: 1rem; }
button { margin-top: 12px; padding: 10px 16px; font-size: 1rem; border-radius: 4px; border: 1px solid #333; background: #1d4ed8; color: #fff; cursor: pointer; }
button:disabled { background: #9ca3af; border-color: #9ca3af; cursor: not-allowed; }
:focus-visible { outline: 3px solid #f59e0b; outline-offset: 2px; }`;

export const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

const itemCount = (session: Session) => [...session.cart.values()].reduce((a, b) => a + b, 0);

function layout(build: BuildConfig, session: Session, title: string, content: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} · Demo Store</title>
<style>${BASE_CSS}${build.extraCss}</style>
</head>
<body>
<header class="site-header"><a class="brand" href="/products">${build.treeOnlyChanges ? '<span aria-hidden="true">Demo Store</span>' : 'Demo Store'}</a><nav><a href="/cart">View cart</a> <span>(${itemCount(session)} in cart)</span></nav></header>
<main>
${content}
</main>
</body>
</html>`;
}

export function productsPage(build: BuildConfig, session: Session): string {
  const items = PRODUCTS.map(
    (p) => `<article class="product">
<h2>${p.name}</h2>
<p class="price">${money(p.priceCents)}</p>
<form method="post" action="/cart/items"><input type="hidden" name="productId" value="${p.id}"><button type="submit" aria-label="Add ${p.name} to cart">Add to cart</button></form>
</article>`,
  ).join('\n');
  return layout(build, session, 'Products', `<h1>Products</h1>\n${items}`);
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

// Both div variants have a button role and a click handler but no key handling,
// so a mouse completes the order. pointerOnly has no tab stop (the keyboard
// cannot reach it); focusableNoKeys has one (Tab reaches it, Enter does nothing).
const placeOrderControl = (build: BuildConfig, disabled: string) => {
  const onclick = `onclick="this.closest('form').submit()"`;
  switch (build.placeOrder) {
    case 'pointerOnly':
      return `<div role="button" class="place-order" ${onclick}>Place order</div>`;
    case 'focusableNoKeys':
      return `<div role="button" tabindex="0" class="place-order" ${onclick}>Place order</div>`;
    case 'actsOnPress':
      // Submits on pointerdown, once; the click that follows a press is swallowed so the order isn't sent twice.
      // Enter fires a click without a pointerdown, so the native submit still works from the keyboard.
      return `<button type="submit" class="place-order"${disabled} onpointerdown="if(!this.dataset.sent){this.dataset.sent='1';this.form.requestSubmit()}" onclick="if(this.dataset.sent)event.preventDefault()">Place order</button>`;
    case 'button':
      return `<button type="submit" class="place-order"${disabled}>Place order</button>`;
  }
};

export function reviewPage(build: BuildConfig, session: Session): string {
  const shipping = session.shipping!;
  const disabled = build.disablePlaceOrderWithItems && session.cart.size > 0 ? ' disabled' : '';
  return layout(build, session, 'Review your order', `<h1>Review your order</h1>
<section class="summary">
${linesHtml(session, build.treeOnlyChanges)}
<p>Ship to: ${escapeHtml(shipping.fullName)}, ${escapeHtml(shipping.address)}</p>
</section>
<form method="post" action="/orders">${placeOrderControl(build, disabled)}</form>`);
}

export function confirmationPage(build: BuildConfig, session: Session): string {
  return layout(build, session, 'Order confirmed', `<h1>Order confirmed</h1>
<p>Order number ${escapeHtml(session.orderNumber ?? '')}. This is a simulated order; nothing was charged.</p>
<p><a href="/products">Continue shopping</a></p>`);
}
