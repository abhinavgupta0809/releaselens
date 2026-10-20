import type { ProfileId, ProfileVerification } from '@releaselens/contracts';

export type ProfileDefinition = {
  id: ProfileId;
  label: string;
  verification: ProfileVerification;
  viewport: { width: number; height: number } | null;
};

// BUILD_PLAN §8.1. A 320px viewport is reflow emulation, never zoom.
// zoom400 stays unsupported until native zoom is verified and integrated (P1-01).
export const PROFILES: Record<ProfileId, ProfileDefinition> = {
  standard: {
    id: 'standard',
    label: 'Standard pointer · 1280×960 viewport · 100% zoom',
    verification: 'verified',
    viewport: { width: 1280, height: 960 },
  },
  reflow320: {
    id: 'reflow320',
    label: 'Reflow emulation · 320×240 CSS-px viewport · 100% zoom (not native browser zoom)',
    verification: 'emulated_reflow',
    viewport: { width: 320, height: 240 },
  },
  zoom400: {
    id: 'zoom400',
    label: 'Native 400% browser zoom — not verified; not executed',
    verification: 'unsupported',
    viewport: null,
  },
};
