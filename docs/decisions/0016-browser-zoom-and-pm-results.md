# 0016: Real browser zoom at 300% and 400%, and results written for a product manager

Date: 2026-12-01 · Status: built on `feat/demo-scenarios` at the owner's request. Completes the part of 0002 marked "still open" that a laptop can settle.

## Zoom

1. **It is the browser's own zoom.** `packages/runner/src/zoom.ts` opens Playwright's Chromium with a throwaway profile and the worker-only extension from 0002, and sets the zoom before the app's first page. CSS zoom, device scale and narrow windows are not used; a test checks the file for them.
2. **Every execution proves it.** The browser's reported zoom, the page width (426 px at 300%, 320 px at 400%, from 1280) and the pixel ratio must agree, or the check ends with no result. Width and ratio are read again after every step. The evidence is saved with the run (`measurements.zoom`).
3. **Pictures are what a person sees.** `page.screenshot()` shrinks under native zoom; the protocol's own capture gives all 1280×960 pixels. Recorded positions stay in page pixels and are scaled only for drawing.
4. **The test scrolls to look for a control before each press**, because most of a zoomed page is off screen. It only scrolls. Both versions are treated the same.
5. `page.evaluate` stays restricted: zoom.ts may read the page size and call the extension, nothing else (`apps/api/test/integrity.test.ts`).
6. A run may use every check (it was capped at four).

Not settled: other machines and Linux workers, and a person repeating the check by hand in desktop Chrome. At 400% the demo's planted bugs are the same ones a phone-sized screen finds, because all three hide a button below 480 px; no demo release is broken only under zoom.

## Evaluation

The answer key got two columns before the zoom checks were scored. 12 releases × 2 zoom levels × 3 repeats: 24 of 24 problem runs caught, 0 of 48 false alarms. With the earlier four checks (30 Nov, same builds): **60 of 60, 0 of 156, 72 of 72 cells stable** (`eval/results/2026-12-01-detection`). The AI models have not been evaluated on zoom cases.

## Results

The owner's feedback: the results weren't clear enough for a product manager. The page was organised by check, so one bug seen by three kinds of people was three cards.

1. **The answer first:** how many new problems, one sentence, and a table of who could do it before and after.
2. **One card per problem**, grouping checks that failed at the same step for the same reason: impact, where, who, what should happen, what happens, the pictures, steps to check it, the AI's explanation labelled as such, and one decision.
3. **One decision with five plain choices.** Each saves the same two values the records always used, once for every check in the group. If saving stops part-way it says so.
4. **Copy as a ticket** and **Copy a summary** use recorded facts only, never the AI's words.
5. **What this didn't test** is always listed. Nothing on the page says a release is fine.
6. Everything that was there before is under "For engineers". Titles and impact sentences come from recorded failure reasons (`apps/web/src/problems.ts`).
