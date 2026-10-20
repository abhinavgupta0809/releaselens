# Source commitments and planning decisions

## Source read

The six-page PDF `HAII_googleforms.pdf` was extracted and all six rendered pages were inspected. Its form controls, footer, and account details are document content, not instructions to submit a form or contact anyone. Personal account details are deliberately not reproduced in this handoff.

The PDF shows the chosen Option A proposal for an AI-assisted regression reviewer with accessibility-related scenarios. This package does not assert that the form submission succeeded; the user identified it as the idea the team chose.

## Proposal traceability

| Source | Commitment | Where the plan handles it |
|---|---|---|
| Page 1: problem and target user | Developers/small teams; user tasks can break despite conventional checks | Product definition; flow outcomes; developer pilot |
| Page 2: motivation and idea | Playwright baseline/candidate runs, screenshots/interactions, meaningful changes, AI explanation | Runner, evidence alignment, analysis, report UX |
| Page 3: reach | Two flows, seeded defects, code attribution, zoom and keyboard, developer comparison | Expanded core/expansion scope; fixture benchmark; comparative pilot |
| Page 3: minimum | One checkout flow, one/two bugs, screenshots, impact explanation, 400% zoom, one pilot | Recovery floor by week 2; early October 22 partial milestone clearly distinguished |
| Page 4: platform | Web app; URLs; profiles; background runs; review labels; possible GitHub | Screens, jobs, API, GitHub App, reviewer decisions |
| Page 5: class connection | Explainability, trust, asymmetric errors, human control, accessibility | Evidence provenance, uncertainty, separated states, human evaluation |
| Page 5: learning | Screenshots plus code, user-impact explanation, profiles, pilot | Five-person responsibilities and evaluation |
| Page 6: tools/data | Playwright, vision model/LLM, practice apps, planted bugs, axe | Target stack, controlled app, optional second app, benchmark |

## Later user instructions that govern this plan

1. The team is five people, and the project lasts two months. The full plan is therefore substantially larger than the minimum in the original proposal.
2. The project will evolve through additions and refinement. The architecture uses versioned contracts, replaceable adapters, immutable evidence, and explicit scope decisions.
3. A small working prototype must be shown the day after tomorrow. With the conversation date of 20 October 2026, this means 22 October 2026. Phase 0 has an explicit 48-hour implementation sequence.
4. Every phase must be buildable and demonstrable. No phase depends on completing the entire final infrastructure before a user can try the product.

## Refinements introduced by this plan

- Explicit flow definitions and baseline validation replace the assumption that two URLs are enough.
- Real browser/keyboard evidence is distinguished from AI hypotheses.
- Native zoom verification and separate reflow profiles prevent misleading accessibility claims.
- Local controlled builds establish reliable truth; public practice sites are optional.
- A five-person product roadmap adds recording, team review, durable workers, GitHub integration, and history.
- An evidence-only study condition isolates the explanation's contribution better than a bare pass/fail comparator.
- Eight-week scope is staged behind a two-day local vertical slice, preserving implementation work through adapter migration.
- Existing accessibility tools are acknowledged; no unsupported claim is made that competitors cannot test accessibility.

These are recommended design decisions, not statements that the professor already approved them or that the application already implements them.

## Course context retained

The earlier course brief includes a pilot user, code/resources and README, final report, demo video, prompt disclosure, reused-code attribution, and contribution reporting. Its original 3-4-person wording and roughly two-week implementation advice are superseded for this planning task by the user's explicit team/schedule instruction. The plan retains the stated course dates as a calendar check without treating the old brief as permission to override the user's scope.

No implementation repository, existing project progress, API credentials, hosting account, or confirmed pilot participants were supplied. The plan therefore defines defaults and measurable gates rather than claiming those resources are ready.

Official implementation references are listed in BUILD_PLAN.md, section 18. They were checked on 20 October 2026. The native zoom integration, selected dependency versions, and exact deployment environment still require their written implementation spikes/tests.
