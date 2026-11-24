import type { BuildId } from '@releaselens/contracts';

// Store-internal build switches. The runner, API and model never see this
// file; they only know opaque build IDs.
export type BuildConfig = {
  extraCss: string;
  disablePlaceOrderWithItems: boolean;
  /** Renders Place order as a clickable element with a button role but no tab stop or key handling. */
  placeOrderPointerOnly: boolean;
};

export const BUILDS: Record<BuildId, BuildConfig> = {
  baseline: { extraCss: '', disablePlaceOrderWithItems: false, placeOrderPointerOnly: false },
  'cand-01': {
    extraCss: `
main { padding: 32px 28px; }
.product, .summary { border: 2px dashed #b9a4ec; margin-bottom: 20px; }
h1 { letter-spacing: 0.02em; }`,
    disablePlaceOrderWithItems: false,
    placeOrderPointerOnly: false,
  },
  'cand-02': { extraCss: '', disablePlaceOrderWithItems: true, placeOrderPointerOnly: false },
  'cand-03': {
    extraCss: `
@media (max-width: 480px) { .place-order { display: none; } }`,
    disablePlaceOrderWithItems: false,
    placeOrderPointerOnly: false,
  },
  'cand-04': {
    extraCss: `
.place-order { display: inline-block; margin-top: 12px; padding: 10px 16px; font-size: 1rem; border-radius: 4px; border: 1px solid #333; background: #1d4ed8; color: #fff; cursor: pointer; }`,
    disablePlaceOrderWithItems: false,
    placeOrderPointerOnly: true,
  },
};

export const isBuildId = (value: unknown): value is BuildId =>
  typeof value === 'string' && Object.hasOwn(BUILDS, value);
