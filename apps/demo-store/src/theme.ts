import type { ScenarioId } from '@releaselens/contracts';

// One base style for the three demo apps. `.place-order` is the last control
// of each journey, styled exactly like a button whatever element renders it.
export const BASE_CSS = `
* { box-sizing: border-box; }
body { margin: 0; font: 16px/1.5 system-ui, sans-serif; color: #1f2328; background: #f7f5f1; }
.site-header { display: flex; flex-wrap: wrap; gap: 8px 16px; justify-content: space-between; align-items: center; padding: 14px 24px; background: #fff; border-bottom: 1px solid #e3ded5; }
.brand { font-weight: 700; font-size: 1.1rem; color: inherit; text-decoration: none; }
main { max-width: 760px; margin: 0 auto; padding: 24px 20px; }
h1 { font-size: 1.6rem; line-height: 1.2; margin: 0 0 16px; }
h2 { font-size: 1.05rem; margin: 0; }
.grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
.product, .summary { background: #fff; border: 1px solid #e3ded5; border-radius: 10px; padding: 16px; margin-bottom: 16px; }
.product svg { display: block; width: 100%; height: 120px; background: #efe9dd; border-radius: 6px; margin-bottom: 12px; }
.price { margin: 2px 0 0; color: #57606a; }
.summary ul { margin: 0 0 8px; padding-left: 20px; }
.lede { color: #57606a; margin: 0 0 16px; }
form { margin: 8px 0; }
.slots { display: flex; flex-wrap: wrap; gap: 12px; }
label { display: block; margin-top: 12px; font-weight: 600; }
input { width: 100%; max-width: 400px; padding: 10px; font: inherit; border: 1px solid #8c959f; border-radius: 6px; }
button, .place-order, .slot { display: inline-block; margin-top: 12px; padding: 10px 18px; font: inherit; line-height: 1.25; border-radius: 8px; border: 1px solid #1d4ed8; background: #1d4ed8; color: #fff; cursor: pointer; }
button:disabled { background: #9ca3af; border-color: #9ca3af; cursor: not-allowed; }
.link-button { display: inline-block; padding: 10px 18px; border-radius: 8px; background: #1d4ed8; color: #fff; text-decoration: none; }
:focus-visible { outline: 3px solid #f59e0b; outline-offset: 2px; }`;

// A visibly different release of each app: colours, spacing and shape only.
export const NEW_LOOK: Record<ScenarioId, string> = {
  shop: `
body { background: #eef4ef; }
.site-header { background: #14532d; color: #fff; border: 0; padding: 20px 32px; }
.site-header a { color: #fff; }
h1 { font-size: 2rem; letter-spacing: -0.02em; }
.product, .summary { border: 0; border-radius: 20px; box-shadow: 0 6px 24px rgb(20 60 30 / 0.12); padding: 22px; }
.product svg { background: #d8e8db; }
button, .place-order { background: #166534; border-color: #166534; border-radius: 999px; padding: 12px 26px; }`,
  clinic: `
body { background: #f3effa; }
.site-header { background: #4c1d95; color: #fff; border: 0; }
.site-header a { color: #fff; }
.summary { border: 0; border-left: 6px solid #7c3aed; border-radius: 4px; }
button, .place-order, .slot { background: #6d28d9; border-color: #6d28d9; border-radius: 4px; }`,
  event: `
body { background: #fff7ed; }
.site-header { background: #7c2d12; color: #fff; border: 0; justify-content: center; }
main { max-width: 560px; text-align: center; }
input { margin: 0 auto; display: block; }
.summary { border: 2px solid #fdba74; border-radius: 24px; }
.summary ul { list-style: none; padding: 0; }
button, .place-order, .link-button { background: #c2410c; border-color: #c2410c; border-radius: 999px; padding: 14px 32px; }`,
};

export const HIDE_FINAL_NARROW = `
@media (max-width: 480px) { .place-order { display: none; } }`;
