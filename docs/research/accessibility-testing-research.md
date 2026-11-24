# Accessibility conditions ReleaseLens can test

**Bottom line:** Automation can give objective old-vs-new numbers for target size, pointer behavior, focus, contrast, text spacing and accessibility-tree structure. It cannot show that a screen-reader user or a person with tremor can finish a task. Report results as "this property changed," never "usable" or "accessible."

**Evidence:** Criteria marked *opened* were read on the W3C page in this run. Others are **Assumption**: standard WCAG 2.2 levels, not re-checked here.

## Candidate checks

| Group | WCAG SC (level) | ReleaseLens test, old vs new | Effort | Can claim | Cannot claim |
|---|---|---|---|---|---|
| Motor | 2.5.8 Target Size Minimum (AA, opened) | Measure bounding boxes of controls; flag under 24×24 px unless the spacing circle clears. | S | Undersized-target count per flow | Conformance; exceptions need judgment |
| Motor | 2.5.2 Pointer Cancellation (A, opened) | Press on each control, drag off, release. Did the action fire on press? | S–M | Control fires on down | That no misfire happens elsewhere |
| Motor | 2.5.7 Dragging Movements (AA, opened) | Find drag-only controls with no click alternative. | M | Drag-only control found | The alternative works well |
| Motor | 2.5.1 Pointer Gestures (A, opened) | Static scan for path or multipoint handlers; check a single-pointer option. | M–L | Gesture-only handler present | Gesture usability |
| Motor | 2.2.1 Timing Adjustable (A, opened) | Scan for timers and refresh; fake clocks. | L | Timer code found | Enough time for each user |
| Motor (product check, no SC) | Double activation | Double-click submit; count server requests. | S | Second request created | WCAG conformance |
| Low vision | 1.4.12 Text Spacing (AA, opened) | Inject the spacing override; count clipped or overlapping text. | S | Clipping count, old vs new | Readability |
| Low vision | 1.4.3 Contrast (AA, opened) | axe `color-contrast`, plus `colorScheme: 'dark'` and `contrast: 'more'`. | S | Failing text nodes | Contrast in images or hover states |
| Low vision | 2.4.7 Focus Visible (AA, opened) | Tab the flow; check the focus outline per step. Overlaps the keyboard profile. | S | Focus indicator present or absent | Whether focus looks clear |
| Low vision | 2.4.13 Focus Appearance (AAA, opened) | Measure focus indicator area and contrast. | M | Area and contrast values | AAA conformance |
| Low vision | Forced colors (not one SC) | `forcedColors: 'active'`; check control borders stay visible. | S | Borders lost in forced mode | Real Windows High Contrast use |
| Low vision | 2.3.3 Animation (AAA, opened) | `reducedMotion: 'reduce'`; count running animations. | S | Animations ignore reduce | — |
| Low vision | 1.4.4 Resize, 1.4.10 Reflow (AA) | Already covered by the zoom and 320px profiles. | done | Existing results | — |
| Blind | 4.1.2 Name, Role, Value (A, page opened) | `toMatchAriaSnapshot` diff plus axe name and role rules. | S–M | Name or role lost | Announcement quality |
| Blind | 1.3.1 Info and Relationships (A, page opened) | Same tree diff: headings, lists, landmarks, table headers. | S–M | Structure changed | Reading experience |
| Blind | 2.4.3 Focus Order (A) | Record focus sequence old vs new. | S | Order changed, skipped, or trapped | Whether the order makes sense |
| Blind | 4.1.3 Status Messages (AA, page opened) | Trigger errors; check live regions. | M | Live region present or absent | Clarity of speech |
| Blind | Real screen reader (Guidepup) | Scripted VoiceOver and NVDA runs; needs OS runners. | L | Scripted announcement text | Usability or task success |

## Top 5 to build next

1. **2.5.8 target-size audit, old vs new (S).** Cheapest objective motor check, and it gives a count per flow.
2. **2.5.2 pointer cancellation (S–M).** Tests the tremor failure directly: an action firing on press, not release.
3. **Accessibility-tree diff plus axe (S–M).** Catches lost labels and roles, the most common screen-reader regression.
4. **Text-spacing and forced-colors overrides (S).** One CSS injection or `emulateMedia` call each, for low vision.
5. **Double-activation on submit (S).** Not a WCAG criterion, but tremor-driven repeats can create duplicate orders.

## What automation cannot claim

- **Screen-reader usability.** Guidepup scripts NVDA and VoiceOver and says it supports their keyboard commands. Its own homepage does not promise human-equivalent results. Maturity and hosted-CI support: **Uncertain**.
- **Tremor usability.** I found no study measuring tremor users' errors at 24px or 44px. The W3C rationale is normative. **I don't know** whether 24px is enough for a given tremor severity.

## Sources

Opened (curl, text confirmed):
- https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum
- https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced
- https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements
- https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures
- https://www.w3.org/WAI/WCAG22/Understanding/pointer-cancellation
- https://www.w3.org/WAI/WCAG22/Understanding/timing-adjustable
- https://www.w3.org/WAI/WCAG22/Understanding/reflow
- https://www.w3.org/WAI/WCAG22/Understanding/resize-text
- https://www.w3.org/WAI/WCAG22/Understanding/text-spacing
- https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum
- https://www.w3.org/WAI/WCAG22/Understanding/focus-visible
- https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance
- https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions
- https://www.w3.org/WAI/WCAG22/Understanding/name-role-value
- https://www.w3.org/WAI/WCAG22/Understanding/status-messages
- https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships
- https://playwright.dev/docs/aria-snapshots
- https://playwright.dev/docs/emulation
- https://guidepup.dev/

Search snippets only, not opened (**Uncertain**): `@axe-core/playwright` API (npm returned 403); axe `target-size` rule wording (dequeuniversity.com); Guidepup virtual-screen-reader caveat and VoiceOver hosted-runner limits (third-party).
