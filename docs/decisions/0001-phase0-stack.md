# 0001 — Phase 0 stack, layout and local adapters

Date: 2026-10-20 · Status: accepted · Backlog: P0-01

## Context

Phase 0 (`docs/PROTOTYPE_OCT22.md`) needs a working UI → API → real browser → evidence → explanation → review loop within 48 hours, on one machine, without auth, Redis, PostgreSQL or cloud storage. `docs/BUILD_PLAN.md` §5.3 fixes the long-term layout.

## Decision

- **pnpm workspace** following BUILD_PLAN §5.3, only the parts Phase 0 needs: `apps/{web,api,demo-store}`, `packages/{contracts,runner,analysis}`, `fixtures/`, `eval/ground-truth/`, `prompts/`, `extensions/zoom-control/`.
- **Workspace packages export TypeScript source** (`"exports": "./src/index.ts"`). tsx, Vite and Vitest consume it directly; there is no build step for packages in Phase 0.
- **Local adapters behind the planned ports**: `FileRunRepository` (JSON manifest per run, atomic tmp+rename writes, one serialized writer per run, append-only `reviews.jsonl`), `LocalArtifactStore` (PNG files addressed by server-issued `art_<uuid>` IDs, never by path), `InProcessDispatcher` (one job slot, FIFO). PostgreSQL/S3/BullMQ adapters replace them in Phase 1 behind the same interfaces.
- **One demo-store source, two instances.** Baseline (:4100) is locked to the `baseline` build. Candidate (:4101) is switched by the API to an opaque build ID (`cand-01`, `cand-02`, `cand-03`) before each run, and the observed build is read before and after each execution. What each candidate build changes is recorded only in `eval/ground-truth/p0-cases.json`.
- **Everything binds to 127.0.0.1**; the runner aborts browser requests to any origin other than the side's fixture origin.

## Runtime and dependency versions

Resolved at install time and pinned exactly (`saveExact: true` in `pnpm-workspace.yaml`; lockfile committed). Later tasks append rows.

| Package | Version | Where |
|---|---|---|
| Node.js | 25.8.2 (developer machine; `engines` ≥22) | runtime |
| pnpm | 12.14.0 | package manager |
| typescript | 7.0.2 | root dev |
| tsx | 4.23.15 | root dev |
| vitest | 5.0.5 | root dev |
| @types/node | 26.6.5 | root dev |
| zod | 4.6.7 | contracts |
| fastify | 5.12.7 | demo-store, api |
| @fastify/formbody | 9.0.1 | demo-store |
| playwright (bundled Chromium) | 1.64.1 | runner |
| @anthropic-ai/sdk | 0.135.0 | analysis |
| AI model (`AI_MODEL`, user decision: Haiku only, $10 budget) | `claude-haiku-5-5` — verified live 2026-10-20 (one call, grounded output, est. $0.0021) | analysis |

## Consequences

- pnpm 12 ignores `.npmrc` `save-exact`; exact pinning lives in `pnpm-workspace.yaml`. esbuild's postinstall is explicitly allowed (`allowBuilds`).
- Node 25 is not an LTS line. Teammates on Node 22/24 LTS should work (`engines >=22`) but that is untested until the second-machine check (P0-10).
- File-backed persistence is single-process and single-user; it is not a hosted or multi-tenant design.
