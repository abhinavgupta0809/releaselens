import type { ProfileId, ProfileVerification } from '@releaselens/contracts';

export type ProfileDefinition = {
  id: ProfileId;
  label: string;
  verification: ProfileVerification;
  viewport: { width: number; height: number } | null;
  /**
   * How steps are performed: pointer actions, only real key events (decision 0007), or
   * pointer actions where every click is preceded by a press that slides off (decision 0009), or
   * pointer actions where the task's last press is made twice (decision 0017).
   */
  input: 'pointer' | 'keyboard' | 'pointer_cancel' | 'double_press';
  /** The browser's own zoom (decision 0016), proved on every execution. Absent means 100%. */
  zoom?: number;
};

// BUILD_PLAN §8.1. A 320px viewport is reflow emulation, never zoom.
export const PROFILES: Record<ProfileId, ProfileDefinition> = {
  standard: {
    id: 'standard',
    label: 'Standard pointer · 1280×960 viewport · 100% zoom',
    verification: 'verified',
    viewport: { width: 1280, height: 960 },
    input: 'pointer',
  },
  // Real key events only: Tab to reach a control, Enter or Space to
  // activate it. This observes keyboard operability in this flow; it is not a
  // screen-reader test and does not establish screen-reader usability.
  keyboard: {
    id: 'keyboard',
    label: 'Keyboard only · Tab to reach, Enter/Space to activate · 1280×960 viewport · 100% zoom (not a screen-reader test)',
    verification: 'verified',
    viewport: { width: 1280, height: 960 },
    input: 'keyboard',
  },
  // WCAG 2.2 SC 2.5.2: before each click, a real press on the control that slides off and is
  // released outside it. The press should do nothing; if the page acts, the step fails. A mis-press
  // that can't be cancelled matters for people with hand tremors, but this is a browser check, not a
  // study with tremor users.
  pointer_cancel: {
    id: 'pointer_cancel',
    label: 'Pointer slip-off · press, slide off and release before each click · 1280×960 viewport · 100% zoom (WCAG 2.5.2 check)',
    verification: 'verified',
    viewport: { width: 1280, height: 960 },
    input: 'pointer_cancel',
  },
  // Decision 0017. A product check, not a WCAG criterion, and not a study with people whose hands shake.
  double_press: {
    id: 'double_press',
    label: 'Double press · the last control is pressed twice quickly · 1280×960 viewport · 100% zoom',
    verification: 'verified',
    viewport: { width: 1280, height: 960 },
    input: 'double_press',
  },
  reflow320: {
    id: 'reflow320',
    label: 'Reflow emulation · 320×240 CSS-px viewport · 100% zoom (not native browser zoom)',
    verification: 'emulated_reflow',
    viewport: { width: 320, height: 240 },
    input: 'pointer',
  },
  // Decision 0012. Phone-sized and tall enough that the control under test is on screen in the screenshot.
  small_screen: {
    id: 'small_screen',
    label: 'Small screen · 390×844 CSS-px viewport · 100% zoom (not a real phone, not browser zoom)',
    verification: 'emulated_reflow',
    viewport: { width: 390, height: 844 },
    input: 'pointer',
  },
  // Decision 0016. Real Chromium zoom in the standard 1280×960 window; the page is laid out in what's left (427 or 320 px).
  zoom300: {
    id: 'zoom300',
    label: 'Browser zoom 300% · real Chromium zoom · 1280×960 window · mouse',
    verification: 'verified',
    viewport: null,
    input: 'pointer',
    zoom: 3,
  },
  zoom400: {
    id: 'zoom400',
    label: 'Browser zoom 400% · real Chromium zoom · 1280×960 window · mouse',
    verification: 'verified',
    viewport: null,
    input: 'pointer',
    zoom: 4,
  },
};
