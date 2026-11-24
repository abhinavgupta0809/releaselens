# 0008 — AI evaluation plan for the PM product

Date: 2026-11-24 · Status: proposed (branch `feat/seed-keyboard-activatable`) · Backlog: P2-06, P2-07, P3 D tasks; adds EV-01..06

## Context

EVALUATION_PLAN v1.0 covered detection, human claim annotation and a developer pilot. Since then the product's user became a PM, a deterministic plain-English layer was added, and live Haiku output was rejected twice by the validator (decision 0003). The plan had no machine-scored explainer check and no evaluation of the validator itself. Its pilot control arm also predates the plain-English cards.

## Decisions

1. Add EVALUATION_PLAN §9: metrics M1–M9 for the explainer, a validator calibration that includes rejected outputs, PM-facing measures, and tasks EV-01..06.
2. Add a deterministic claim linter to the validator (EV-02), so release-safety, conformance, assistive-tech-use and free-text code-cause claims are blocked like other invalid output. The pre-block rate is reported.
3. Both pilot arms include the plain-English cards. The AI is evaluated for what it adds beyond them.
4. `cand-05` (R09 class) is a development and demo build and doesn't count as held-out. **Open for owner D:** build a separate held-out R09 case on a different control, or move R09 to the development split. Record the choice here before any held-out run.
5. Live evaluation batches use `claude-haiku-5-5` only, within the $10 budget, and each batch is approved by Abhinav first.

## Consequences

- Until EV-02 lands, a summary claiming the release is safe would pass the validator. The PM report's `/safe/i` E2E checks cover only the deterministic text, which E2E runs with model calls off.
- Adding focus-sequence evidence (EV-03) changes the prompt input, so it is prompt v3. Saved v2 records remain valid and cite v2.
