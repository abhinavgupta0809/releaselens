# 0002 — Native 400% zoom capability spike

Date: 2026-10-20 (run at 2026-10-21T00:00:37Z UTC) · Status: **spike passed on a developer laptop; not integrated; not a completed requirement** · Backlog: P0-04, P0-09, next P1-01

## Question

Can the runner apply and verify **native** Chromium zoom at 400% (BUILD_PLAN §8.2), as opposed to CSS zoom, `deviceScaleFactor` or a narrow viewport?

## Method

`pnpm spike:zoom` (`scripts/spike-zoom.ts`) launches Playwright's bundled Chromium as a persistent context with a unique temporary profile, `--window-size=1280,960`, `viewport: null`, and the worker-only extension in `extensions/zoom-control/`. The extension's service worker calls `chrome.tabs.setZoomSettings` / `setZoom(tabId, 4)` / `getZoom` on the one tab whose URL matches the fixture origin (never "the active tab"). The script measures the page before and after zoom and after a full navigation, and reruns with per-tab scope for comparison. Evidence: `docs/decisions/evidence/zoom-spike-headless-2026-10-21T00-00-37-960Z.json`.

Environment: macOS darwin/arm64, Node 25.8.2, Playwright 1.64.1, Chromium 156.0.8078.4, **headless** (`channel: 'chromium'`). Headed mode was not needed and was not run.

## Measured results (per-origin scope)

| Check | Measured | Expected | Result |
|---|---|---|---|
| Calibration at 100% | innerWidth 1280, innerHeight 873, DPR 1 | ≈1280 CSS px | pass |
| `getZoom` after `setZoom(4)` | 3.9999999999999996 | 4 (±1e-6) | pass |
| CSS viewport at 400% | 320 × 218, visualViewport scale 1 | ≈320 CSS px | pass |
| devicePixelRatio at 400% | 4 | ≈4 | pass |
| After full navigation (/products → /cart) | zoom 3.9999999999999996, innerWidth 320 | still 400% | pass |
| Candidate build 03 at native 400% | Place order not visible | hidden (defect reproduces) | pass |

Per-tab scope (informational): zoom applied correctly but **reset to 100% (innerWidth 1280) after navigation**, which matches Chrome's documented per-tab behaviour. Per-origin scope is the usable path; the temporary profile per execution keeps it job-scoped.

## Findings that affect integration

1. **Window chrome:** at `--window-size=1280,960` the content viewport is 1280 × 873, not 1280 × 960. The zoom profile must calibrate the window so the 100% content width is 1280 and record actual height.
2. **Screenshot resolution:** the viewport screenshot under native zoom came back 320 × 218 px (5.5 KB), i.e. CSS-pixel size, not the 1280 × 873 device pixels a person sees. Before zoom400 evidence is used, verify the capture scale (e.g. `scale: 'device'`) or record this as a capture limitation.
3. `getZoom` returns floating-point values; compare with a tolerance.

## Decision

- Native zoom via the worker-only extension, **per-origin scope, headless Chromium**, is the path to integrate in P1-01.
- **The Phase 0 demo does not claim native zoom.** `zoom400` stays `unsupported` in `packages/runner/src/profiles.ts`; the narrow-condition demo uses `reflow320`, labelled "Reflow emulation … (not native browser zoom)".

> Update 2026-12-01: integrated with per-execution checks and full-size screenshots; see 0016. The Linux worker and the human check below are still open.

## Still open (required before zoom400 can be called complete)

- Integrate as a runner profile with per-execution verification (getZoom + measured width) and correct screenshot scale.
- Run the spike in the deployment image (Linux worker), not only this laptop.
- **Human check (pending, needs a person):** in desktop Chrome, set zoom to 400% on `http://127.0.0.1:4101/review` with Candidate build 03 active (after `pnpm dev:prototype`, start any cand-03 run, then add an item and go through checkout manually) and confirm the Place order button is not visible. Record the result here.
