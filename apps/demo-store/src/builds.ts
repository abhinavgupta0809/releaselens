import type { BuildId, ScenarioId } from '@releaselens/contracts';
import { FIXED_NOTICE, HIDE_FINAL_NARROW } from './theme';

// Store-internal build switches. The runner, API and model never see this
// file; they only know opaque build IDs.
/** Today's design, a small visible refresh of it, or a full redesign (new layout and new screens' structure). */
export type Look = 'classic' | 'refresh' | 'redesign';
export type BuildConfig = {
  look: Look;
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
  /** Shop only (decision 0017): the order is sent in the background with nothing to stop a second press. */
  repeatableOrder?: boolean;
  /** Clinic only (decision 0017): the review page has a fixed header and a fixed notice that together can fill a short page. */
  fixedNotice?: boolean;
  /**
   * Accessibility-tree changes with no task impact (decision 0010): the header "Demo Store" link's
   * text is hidden from assistive technology (the link loses its name), and order lines render as
   * plain divs instead of a list. Every flow step still works.
   */
  treeOnlyChanges?: boolean;
};

const plain = (over: Partial<BuildConfig> = {}): BuildConfig => ({ look: 'classic', extraCss: '', disableFinal: false, finalControl: 'button', ...over });
const refresh = (over: Partial<BuildConfig> = {}): BuildConfig => plain({ ...over, look: 'refresh' });
const redesign = (over: Partial<BuildConfig> = {}): BuildConfig => plain({ ...over, look: 'redesign' });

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
  // Decision 0012: the demo scenarios. Looks: decision 0015.
  'cand-08': redesign({ extraCss: HIDE_FINAL_NARROW }),
  'cand-09': refresh({ finalControl: 'pointerOnly' }),
  'cand-10': redesign(),
  'cand-11': plain({ finalControl: 'actsOnPress' }),
  'cand-12': redesign({ disableFinal: true }),
  'cand-13': refresh({ slotsWithoutKeys: true }),
  'cand-14': redesign(),
  'cand-15': plain({ extraCss: HIDE_FINAL_NARROW }),
  'cand-16': redesign({ extraCss: HIDE_FINAL_NARROW }),
  'cand-17': refresh({ finalControl: 'actsOnPress' }),
  'cand-18': redesign(),
  'cand-19': plain({ finalControl: 'pointerOnly' }),
  'cand-20': redesign({ fixedNotice: true, extraCss: FIXED_NOTICE }),
  'cand-21': redesign({ repeatableOrder: true }),
};

export const isBuildId = (value: unknown): value is BuildId =>
  typeof value === 'string' && Object.hasOwn(BUILDS, value);
