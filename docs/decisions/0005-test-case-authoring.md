# 0005 — Test case authoring: a PM writes and saves flows without code

Date: 2026-11-24 · Status: proposed (branch `feat/test-cases`, not merged) · Backlog: P2-01 (flow editor and immutable versions), without the recorder (P2-02) or auth (P2-04)

## Context

Decision 0004 let a user compare their own baseline and candidate URLs, but only by pasting flow JSON. The product goal is that a PM with no engineering help can write the test, save it, and run it. P2-01's acceptance: save, edit and validate a new supported flow with no runner code changes.

## Decisions

1. **A test case is a named, versioned flow.** Contract: `packages/contracts/src/test-case.ts`. The editor sends a `TestCaseDraft` (name, task, fixtureRef, steps). The server assigns `schemaVersion` and the flow id `<testCaseId>-v<n>`, then validates with the existing `FlowSchema`. No DSL change: the five step kinds and three target kinds stay exactly as they were, so the runner is untouched.
2. **Versions are immutable.** Editing saves version n+1. Files are `data/test-cases/<id>/v<n>.json`; each is written to a temp file and hard-linked into place, which fails if the file exists, so a saved version can't be overwritten, even by a second process. A save must name the version it was based on (`basedOnVersion`); if that isn't the latest, the save is refused (409 `version_conflict`) instead of silently replacing someone's edit.
3. **Runs keep the version they ran.** A run started from a test case is an ordinary custom run (decision 0004) carrying that version's full flow, and the run stores it with its `flowHash`. The flow id names the version (`refund-v2`) in the run list and report. Later edits can't change an old run. `run-job.ts` and the run contracts didn't need to change.
4. **Built-ins.** `fixtures/flows/*.json` ship as read-only test cases at version 1 (`checkout`, `testsmith-add-to-cart`, ids without the `-vN` suffix). Their flow content and hash are unchanged. Editing one is refused (409 `read_only`); the UI offers "Copy to edit". A saved test case can never take a built-in's id or the route word `new`.
5. **Plain-English validation lives in the contract** (`checkDraft`, `describeDraftProblem`), so the editor and the API give the same messages. Messages are keyed by field (`name`, `step:2:path`, …) for placement next to the input, and never contain Zod paths, patterns or codes. The draft also rejects duplicate step ids, which `FlowSchema` alone allows and which would misalign evidence.
6. **API** (all under `/api/v1`, matching existing routes): `GET /test-cases`, `GET /test-cases/:id`, `GET /test-cases/:id/versions/:n`, `POST /test-cases` `{draft}`, `POST /test-cases/:id/versions` `{basedOnVersion, draft}`. The envelope is strict: an extra key such as a client-chosen id is refused. Validation failures return `{error: {code: 'validation_error', message, problems}}`.
7. **UI.** `/test-cases` (list), `/test-cases/new` (optionally `?from=<id>` to copy), `/test-cases/:id` (latest; `?version=n` shows an older one read-only). Step builders: Go to page, Click, Type, Check visible, Checkpoint; add, reorder (ids stay stable) and delete. A read-only JSON fold is there for engineers. "Run against old vs new" goes to `/?testCase=<id>&version=<n>`, and New comparison runs exactly that version. New comparison's "Your app" mode gets a Test case picker; pasting JSON stays the default when nothing is linked, so the existing e2e tests keep their path.

## Not done / limitations

- No recorder, assertion picker or secret references (P2-02/P2-03). Typed values still come only from `fixtures/data/<fixtureRef>(.local).json` on the API machine.
- No "baseline validation" of a new version before it can be run (BUILD_PLAN §6.3 asks for validation evidence per version). A saved version is schema-valid, not proven to pass on the baseline.
- No author per version (single-user Phase 0). No delete or archive.
- The run doesn't store a `{testCaseId, version}` reference. The link is the flow id plus the hash. A server-side "run test case by reference" would need a `CreateCustomRunInput` change in `run.ts`. That's left out to keep this slice off shared contracts.
