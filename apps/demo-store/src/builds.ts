import type { BuildId } from '@releaselens/contracts';

// Store-internal build switches. The runner, API and model never see this
// file; they only know opaque build IDs.
export type BuildConfig = {
  extraCss: string;
  disablePlaceOrderWithItems: boolean;
  /**
   * How Place order is rendered:
   * - `button`: a native submit button.
   * - `pointerOnly`: a clickable element with a button role, no tab stop and no key handling.
   * - `focusableNoKeys`: the same, but with a tab stop, so Tab reaches it and Enter/Space do nothing.
   * - `actsOnPress`: a native submit button that also submits on pointerdown, so a press
   *   that slides off before release still places the order (WCAG 2.5.2). Keyboard and click still work.
   */
  placeOrder: 'button' | 'pointerOnly' | 'focusableNoKeys' | 'actsOnPress';
  /**
   * Accessibility-tree changes with no task impact (decision 0010): the header "Demo Store" link's
   * text is hidden from assistive technology (the link loses its name), and order lines render as
   * plain divs instead of a list. Every flow step still works.
   */
  treeOnlyChanges?: boolean;
};

const DIV_BUTTON_CSS = `
.place-order { display: inline-block; margin-top: 12px; padding: 10px 16px; font-size: 1rem; border-radius: 4px; border: 1px solid #333; background: #1d4ed8; color: #fff; cursor: pointer; }`;

export const BUILDS: Record<BuildId, BuildConfig> = {
  baseline: { extraCss: '', disablePlaceOrderWithItems: false, placeOrder: 'button' },
  'cand-01': {
    extraCss: `
main { padding: 32px 28px; }
.product, .summary { border: 2px dashed #b9a4ec; margin-bottom: 20px; }
h1 { letter-spacing: 0.02em; }`,
    disablePlaceOrderWithItems: false,
    placeOrder: 'button',
  },
  'cand-02': { extraCss: '', disablePlaceOrderWithItems: true, placeOrder: 'button' },
  'cand-03': {
    extraCss: `
@media (max-width: 480px) { .place-order { display: none; } }`,
    disablePlaceOrderWithItems: false,
    placeOrder: 'button',
  },
  'cand-04': { extraCss: DIV_BUTTON_CSS, disablePlaceOrderWithItems: false, placeOrder: 'pointerOnly' },
  'cand-05': { extraCss: DIV_BUTTON_CSS, disablePlaceOrderWithItems: false, placeOrder: 'focusableNoKeys' },
  'cand-06': { extraCss: '', disablePlaceOrderWithItems: false, placeOrder: 'actsOnPress' },
  'cand-07': { extraCss: '\n.summary-lines > div { padding-left: 24px; }', disablePlaceOrderWithItems: false, placeOrder: 'button', treeOnlyChanges: true },
};

export const isBuildId = (value: unknown): value is BuildId =>
  typeof value === 'string' && Object.hasOwn(BUILDS, value);
