import type { BuildConfig } from './builds';
import { BASE_CSS } from './theme';

export const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function page(build: BuildConfig, o: { title: string; site: string; header: string; content: string }): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(o.title)} · ${escapeHtml(o.site)}</title>
<style>${BASE_CSS}${build.extraCss}</style>
</head>
<body>
<header class="site-header">${o.header}</header>
<main>
${o.content}
</main>
</body>
</html>`;
}

// Both div variants have a button role and a click handler but no key handling,
// so a mouse completes the step. pointerOnly has no tab stop (the keyboard
// cannot reach it); focusableNoKeys has one (Tab reaches it, Enter does nothing).
export function finalControl(build: BuildConfig, label: string, disabled: boolean): string {
  const onclick = `onclick="this.closest('form').submit()"`;
  const off = disabled ? ' disabled' : '';
  switch (build.finalControl) {
    case 'pointerOnly':
      return `<div role="button" class="place-order" ${onclick}>${label}</div>`;
    case 'focusableNoKeys':
      return `<div role="button" tabindex="0" class="place-order" ${onclick}>${label}</div>`;
    case 'actsOnPress':
      // Submits on pointerdown, once; the click that follows a press is swallowed so the form isn't sent twice.
      // Enter fires a click without a pointerdown, so the native submit still works from the keyboard.
      return `<button type="submit" class="place-order"${off} onpointerdown="if(!this.dataset.sent){this.dataset.sent='1';this.form.requestSubmit()}" onclick="if(this.dataset.sent)event.preventDefault()">${label}</button>`;
    case 'button':
      return `<button type="submit" class="place-order"${off}>${label}</button>`;
  }
}
