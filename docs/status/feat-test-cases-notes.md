# feat/test-cases: status notes (2026-11-24)

Branch `feat/test-cases` off `pm-platform`. Decision record: `docs/decisions/0005-test-case-authoring.md`.

## What runs
- Test case library API, file-backed under `data/test-cases/`, with immutable versions, conflict refusal and read-only built-ins.
- Editor UI with plain-language step builders, plain-English problems next to each field, version history, a copy-to-edit for built-ins, and a JSON fold.
- "Run against old vs new" opens New comparison with that exact version selected; the run stores that version's flow and hash.

## Commands and results (this worktree, Node v25.8.2)
- `pnpm typecheck`: clean (`tsc -p tsconfig.json --noEmit`, no output).
- `pnpm test`: 21 files, 172 tests passed. New: `apps/api/test/test-cases.test.ts` (15), `apps/web/test/test-cases.test.tsx` (10).
- `vite build` of apps/web into a scratch dir: built.
- NOT run: `pnpm test:e2e` (shared fixed ports). `e2e/test-cases.spec.ts` was added for later and has never been executed.
- NOT done: a manual click-through in a real browser.

## Merge notes for pm-platform
- `apps/web/src/App.tsx`: path state now includes `location.search`; adds `pathname`/`search` parsing, a `<nav className="app-nav">` with two links in the header, and routes for `/test-cases`, `/test-cases/new`, `/test-cases/:id`. NewComparison gets `key={search}` and a `search` prop.
- `apps/api/src/server.ts`: optional `testCases?: TestCaseRepository` on `ServerDeps`; routes are registered only when it is supplied (existing tests unchanged).
- `apps/api/src/main.ts`: constructs `FileTestCaseRepository(config.dataDir, loadBuiltinFlows('fixtures/flows'))` and passes `testCases`.
- `packages/contracts/src/index.ts`: one added line, `export * from './test-case'`.
- `NewComparison.tsx`: Test case picker in "Your app" mode; the JSON textarea is unchanged and is still the default when no test case is linked.
- CSS is in `apps/web/src/test-cases.css` (imported by the test case pages); `.app-nav` is defined there. `styles.css` is untouched.

## Next smallest task
Run `e2e/test-cases.spec.ts` once the ports are free, then do a manual click-through. After that, check each new version against the baseline before it can be run (§6.3 validation evidence).
