import type { BuildId, ScenarioId } from '@releaselens/contracts';
import { HIDE_FINAL_NARROW, NEW_LOOK } from './theme';

// Store-internal build switches. The runner, API and model never see this
// file; they only know opaque build IDs.
export type BuildConfig = {
  extraCss: string;
  /** Renders the last control of the journey disabled (in the shop: when the cart has an item). */
  disableFinal: boolean;
  /**
   * How the last control is rendered:
   * - `button`: a native submit button.
   * - `pointerOnly`: a clickable element with a button role, no tab stop and no key handling.
   * - `focusableNoKeys`: the same, but with a tab stop, so Tab reaches it and Enter/Space do nothing.
   * - `actsOnPress`: a native submit button that also submits on pointerdown, so a press
   *   that slides off before release still acts (WCAG 2.5.2). Keyboard and click still work.
   */
  finalControl: 'button' | 'pointerOnly' | 'focusableNoKeys' | 'actsOnPress';
  /** Clinic only: time slots take focus but have no key handling. */
  slotsWithoutKeys?: boolean;
  /**
   * Accessibility-tree changes with no task impact (decision 0010): the header "Demo Store" link's
   * text is hidden from assistive technology (the link loses its name), and order lines render as
   * plain divs instead of a list. Every flow step still works.
   */
  treeOnlyChanges?: boolean;
};

const plain = (over: Partial<BuildConfig> = {}): BuildConfig => ({ extraCss: '', disableFinal: false, finalControl: 'button', ...over });
const newLook = (app: ScenarioId, over: Partial<BuildConfig> = {}): BuildConfig => plain({ ...over, extraCss: NEW_LOOK[app] + (over.extraCss ?? '') });

export const BUILDS: Record<BuildId, BuildConfig> = {
  baseline: plain(),
  'cand-01': plain({
    extraCss: `
main { padding: 32px 28px; }
.product, .summary { border: 2px dashed #b9a4ec; margin-bottom: 20px; }
h1 { letter-spacing: 0.02em; }`,
  }),
  'cand-02': plain({ disableFinal: true }),
  'cand-03': plain({ extraCss: HIDE_FINAL_NARROW }),
  'cand-04': plain({ finalControl: 'pointerOnly' }),
  'cand-05': plain({ finalControl: 'focusableNoKeys' }),
  'cand-06': plain({ finalControl: 'actsOnPress' }),
  'cand-07': plain({ extraCss: '\n.summary-lines > div { padding-left: 24px; }', treeOnlyChanges: true }),
  // Decision 0012: the demo scenarios.
  'cand-08': newLook('shop', { extraCss: HIDE_FINAL_NARROW }),
  'cand-09': plain({ finalControl: 'pointerOnly' }),
  'cand-10': newLook('shop'),
  'cand-11': plain({ finalControl: 'actsOnPress' }),
  'cand-12': newLook('clinic', { disableFinal: true }),
  'cand-13': plain({ slotsWithoutKeys: true }),
  'cand-14': newLook('clinic'),
  'cand-15': plain({ extraCss: HIDE_FINAL_NARROW }),
  'cand-16': newLook('event', { extraCss: HIDE_FINAL_NARROW }),
  'cand-17': plain({ finalControl: 'actsOnPress' }),
  'cand-18': newLook('event'),
  'cand-19': plain({ finalControl: 'pointerOnly' }),
};

export const isBuildId = (value: unknown): value is BuildId =>
  typeof value === 'string' && Object.hasOwn(BUILDS, value);
