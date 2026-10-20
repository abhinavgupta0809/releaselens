import type { BuildId } from '@releaselens/contracts';

// Store-internal build switches. The runner, API and model never see this
// file; they only know opaque build IDs.
export type BuildConfig = {
  extraCss: string;
  disablePlaceOrderWithItems: boolean;
};

export const BUILDS: Record<BuildId, BuildConfig> = {
  baseline: { extraCss: '', disablePlaceOrderWithItems: false },
  'cand-01': {
    extraCss: `
main { padding: 32px 28px; }
.product, .summary { border: 2px dashed #b9a4ec; margin-bottom: 20px; }
h1 { letter-spacing: 0.02em; }`,
    disablePlaceOrderWithItems: false,
  },
  'cand-02': { extraCss: '', disablePlaceOrderWithItems: true },
  'cand-03': {
    extraCss: `
@media (max-width: 480px) { .place-order { display: none; } }`,
    disablePlaceOrderWithItems: false,
  },
};

export const isBuildId = (value: unknown): value is BuildId =>
  typeof value === 'string' && Object.hasOwn(BUILDS, value);
