# 0015: Designed demo apps and a view that marks every change

Date: 2026-11-30 · Status: built on `feat/demo-scenarios` at the owner's request

## Why

The owner's feedback: the visual designs weren't good enough, nothing showed what had changed, and old and new looked like the same flow. They were right: B and D were pixel-identical to today's version, A and C were mostly a recolour, and no screen pointed at a difference.

## Decisions

1. **The three demo apps are designed** (`apps/demo-store`): drawn products and people, own type and colour per app. No asset comes from elsewhere.
2. **Three looks per app.** Today's design; a *refresh* (release B: banner, colour, shape); a *redesign* (A and C: new layout, progress steps, side panels, a cart drawer, a ticket). D keeps today's look on purpose. Every look has the same fields, controls, names and requests, so the same flow runs on all; tests check it. A differs from C only by its planted change (tested).
3. **Changes are measured, not written** (`scripts/lib/screen-changes.ts`). The browser lists what is on each screen; elements are paired by what they are and say; added, removed and restyled ones are numbered. No AI and no labels are involved. Limits: it compares looks and positions on the flow's own screens, above the fold, reached with a mouse. It doesn't see behaviour; that's the regression test's job.
4. **Step 1 is "See what changed"**: the journey with a count per screen, then *Show changes*, *Slide to compare* or *Try it yourself*. A visibly missing button is shown as missing, so some broken releases can be spotted there. Use the event app's B or D for a pilot.
5. **Identical is said out loud**: "Every pixel is the same", with the code difference beside it.

## What this did to the evaluation

- Detection was rerun on the new apps (`eval/results/2026-11-30-detection`): 36 of 36, 0 of 108, 48 of 48 cells stable; earlier builds 15 of 15. The same as before the redesign. No model was called.
- The screenshot comparison changed because more releases now look different: it flags **7 of 9** broken versions (was 5 of 9) and still **3 of 3** harmless redesigns. Nobody should quote 5 of 9 for the current apps. The earlier result stays in `eval/results/2026-11-29-detection`.
- The AI answers and the judge were **not** rerun. They describe the apps' earlier look, and the Evals page says so.
- The shop's name on screen is now Marlow Goods. Frozen cases and recorded runs keep the old screens.
