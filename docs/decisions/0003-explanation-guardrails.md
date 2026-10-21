# 0003 — Live explanation guardrails: Haiku only, spend guard, no-diff cause rule

Date: 2026-10-20 · Status: accepted · Backlog: P0-07

## Context

The owner supplied an Anthropic API key with two conditions: use Claude Haiku only for API work, and an initial budget of $10. The first live demo runs then exposed a gap between BUILD_PLAN §10.3 ("absence of a diff produces `suggestedCause: null`") and the §10.4 system prompt, which never says so.

## Decisions

1. **Model:** `AI_MODEL=claude-haiku-5-5` in the gitignored `.env`. Code has no default model.
2. **Spend guard** (`packages/analysis/src/budget.ts`, `apps/api/src/adapters/file-spend-ledger.ts`):
   - Live mode requires `AI_BUDGET_USD`; a key without a budget is refused, not run unbounded.
   - Before each call the guard reserves the worst case (100K input + 16K output tokens) and refuses if it does not fit in the remaining budget.
   - Models without a dated price in `PRICE_TABLE` are refused. Haiku 5.5: $0.10 / $0.50 per MTok (≤100K-token prompts), $0.50 / $2.50 above, as of 2026-10-06 per the claude-api skill.
   - Estimated spend is appended to `data/ai-spend.jsonl` (never reset by `demo:reset`). It is an estimate; the Anthropic Console spend limit is the authoritative cap and should also be set to $10.
3. **Prompt v2** (`prompts/finding-analysis/v2/`): v1 plus "If CODE CONTEXT is none, set suggestedCause to null." v1 is kept unchanged because saved records cite it.
4. **Schema constraint:** with no code context, the structured-output schema sent to the model allows only `null` for `suggestedCause` (`AnalysisResponseNoCauseSchema`). The validator still rejects any cause without valid code evidence.
5. **E2E and unit tests never call the live model** (`RL_DISABLE_DOTENV=1` for E2E; fake or local stand-in providers in unit tests).

## Evidence

| Run | Prompt | Result |
|---|---|---|
| run_mvhbunys_ef6e83 (smoke) | v1 | live_ai, valid, 13.2 s |
| run_mvhcle1c_feab9e, cand-02 | v1 | **invalid**: model proposed a code cause with no diff → shown as "AI explanation unavailable" |
| run_mvhcn89q_025b48, cand-02 | v2 | **invalid** again for the same reason (prompt rule alone insufficient for Haiku here) |
| run_mvhcpcp5_78a9ee, cand-02 | v2 + null-only schema | live_ai, valid |
| run_mvhcpu0d_eef169, cand-03 reflow320 | v2 + null-only schema | live_ai, valid |

Total estimated spend after these runs: $0.0114 of $10.

## Consequences

- The validator rejected ungrounded model output twice in real use and the UI showed "AI explanation unavailable" with the reason, as designed. That behaviour is worth showing in the demo or pilot as an example of a challenged AI suggestion.
- When diff ingestion arrives (P3-04), `codeContext: true` switches back to the schema that permits a hypothesis with code evidence IDs.
