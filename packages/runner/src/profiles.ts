import type { ProfileId, ProfileVerification } from '@releaselens/contracts';

export type ProfileDefinition = {
  id: ProfileId;
  label: string;
  verification: ProfileVerification;
  viewport: { width: number; height: number } | null;
  /** How steps are performed: pointer actions, or only real key events (decision 0007). */
  input: 'pointer' | 'keyboard';
};

// BUILD_PLAN §8.1. A 320px viewport is reflow emulation, never zoom.
// zoom400 stays unsupported until native zoom is verified and integrated (P1-01).
export const PROFILES: Record<ProfileId, ProfileDefinition> = {
  standard: {
    id: 'standard',
    label: 'Standard pointer · 1280×960 viewport · 100% zoom',
    verification: 'verified',
    viewport: { width: 1280, height: 960 },
    input: 'pointer',
  },
  // Real key events only: Tab/Shift+Tab to reach a control, Enter or Space to
  // activate it. This observes keyboard operability in this flow; it is not a
  // screen-reader test and does not establish screen-reader usability.
  keyboard: {
    id: 'keyboard',
    label: 'Keyboard only · Tab/Shift+Tab to reach, Enter/Space to activate · 1280×960 viewport · 100% zoom (not a screen-reader test)',
    verification: 'verified',
    viewport: { width: 1280, height: 960 },
    input: 'keyboard',
  },
  reflow320: {
    id: 'reflow320',
    label: 'Reflow emulation · 320×240 CSS-px viewport · 100% zoom (not native browser zoom)',
    verification: 'emulated_reflow',
    viewport: { width: 320, height: 240 },
    input: 'pointer',
  },
  zoom400: {
    id: 'zoom400',
    label: 'Native 400% browser zoom — not verified; not executed',
    verification: 'unsupported',
    viewport: null,
    input: 'pointer',
  },
};
