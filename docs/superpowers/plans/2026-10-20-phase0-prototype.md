# Phase 0 Prototype (22 Oct 2026) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One complete local loop — React UI → Fastify API → real Playwright checkout on baseline and candidate → screenshots and step evidence → deterministic comparison → explanation with visible provenance → human review that survives refresh and API restart — plus a benign control and an honestly labelled narrow-viewport (reflow) run.

**Architecture:** pnpm workspace. `packages/contracts` (Zod, no Node/UI imports) is shared by everything. `apps/demo-store` is one source served twice (baseline :4100 locked to `baseline`; candidate :4101 switched to an opaque build ID by the API before each run). `packages/runner` interprets the flow DSL with Playwright. `packages/analysis` classifies pairs, builds evidence bundles, produces deterministic summaries, and calls the model through a provider interface. `apps/api` owns the ports (`RunRepository`, `ArtifactStore`, `JobDispatcher`), their local adapters, the run orchestrator, and HTTP routes. `apps/web` polls the API once a second.

**Tech Stack:** Node (≥22; developed on 25.8.2), pnpm, TypeScript, Zod, Fastify, Playwright (bundled Chromium), React + Vite, Vitest (+ jsdom, Testing Library), `@anthropic-ai/sdk`, tsx.

**Spec:** `docs/PROTOTYPE_OCT22.md` (authoritative for Phase 0 scope) and `docs/BUILD_PLAN.md` §6.2–6.4, §7.3, §8.1–8.2, §9.2–9.4, §10.1–10.4. Integrity rules: `CLAUDE.md`. Backlog IDs: `docs/BACKLOG.md` P0-01…P0-10.

## Global Constraints

- Ports, all bound to `127.0.0.1`: web 3000, API 3001, baseline store 4100, candidate store 4101.
- Persistence: `data/runs/<runId>/manifest.json`, `data/runs/<runId>/artifacts/<artifactId>.png`, `data/runs/<runId>/reviews.jsonl`, `data/runs/<runId>/model-calls/<findingId>.json`. Root overridable with `RL_DATA_DIR` (tests use temp dirs).
- Manifest writes are atomic (write `*.tmp` then `rename`) through one serialized writer per run. Reviews are append-only.
- Timeouts: navigation 30 000 ms; action/assertion 8 000 ms; execution 120 000 ms; pair 300 000 ms.
- `standard` profile: 1280×960 CSS-px viewport, deviceScaleFactor 1, 100% zoom. `reflow320`: 320×240 CSS-px viewport, 100% zoom, labelled reflow emulation, never zoom. `zoom400`: `unsupported` in Phase 0 unless Task 10 verifies it **and** a later task integrates it.
- Never: `force: true`, `locator.focus()`, JS-dispatched clicks/values, selector healing, CSS `zoom`/`deviceScaleFactor`/transforms as zoom.
- Steps after a blocking failure are `not_executed`, never `passed`.
- The runner aborts every browser request whose origin is not the side's fixture origin.
- Exact UI copy: `Deterministic evidence summary — live AI analysis not configured.` · `AI explanation unavailable` · `No regression detected in {n} completed comparison(s)` · never "safe"/"passed release".
- Candidate builds are opaque in UI, API and prompts: `cand-01`, `cand-02`, `cand-03`, shown as "Candidate build 01/02/03". Defect descriptions live only in `eval/ground-truth/p0-cases.json`; no file under `packages/runner`, `packages/analysis`, `apps/api/src` or `prompts/` may reference `ground-truth`.
- `ANTHROPIC_API_KEY` and `AI_MODEL` are read server-side only, never logged, persisted, or sent to the web client. `AI_MODEL` has no default; take the value from the `claude-api` skill at Task 7, not memory.
- Dependencies: add with `pnpm add` at execution time (latest stable), pinned exactly via `.npmrc` `save-exact=true`; commit `pnpm-lock.yaml`; record resolved versions in `docs/decisions/0001-phase0-stack.md`. Do not hand-write version numbers.
- Synthetic data only (fake name/address, fixed prices, simulated orders).
- Work on branch `phase0-prototype`; commit at the end of every task.

## Review Focus

1. **Fixture server stopped before/mid-run** → that side is `infrastructure_error`/`inconclusive`, the pair is `inconclusive`, no regression finding, run `partial`. Tests: Task 3 (runner), Task 5 (job), Task 6 (`/health/ready` 503).
2. **Artifact ID used as a path** (`../../etc/passwd`, URL-encoded) → 404, never a filesystem read. Tests: Task 4 (store), Task 6 (route).
3. **Review note containing HTML or >2 000 chars** → stored literally / rejected 400; rendered as inert text. Tests: Task 6, Task 8.
4. **Second "Run comparison" while one is running** → second run visibly `queued`, starts after the first; no shared browser state. Tests: Task 4 (dispatcher), Task 6.
5. **Candidate build changes during a run** (observed build before ≠ after) → pair `inconclusive` with note `deployment_changed`, no regression finding. Test: Task 5.

---

### Task 1: Workspace, shared contracts, flow fixture (P0-01)

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `.npmrc`, `tsconfig.base.json`, `tsconfig.json`, `vitest.config.ts`, `.env.example`
- Create: `packages/contracts/package.json`, `packages/contracts/src/{index,enums,flow,run,artifact,review,analysis,api}.ts`
- Create: `fixtures/flows/checkout-v1.json`, `fixtures/data/checkout-standard-v1.json`
- Create: `docs/decisions/0001-phase0-stack.md`
- Test: `packages/contracts/test/contracts.test.ts`

**Interfaces:**
- Produces (all exported from `@releaselens/contracts`):
  - Enums from BUILD_PLAN §6.2 verbatim: `RunStatus`, `ExecutionStatus`, `TaskOutcome`, `ComparisonStatus`, `AnalysisStatus`, `ReviewDisposition`, `ReviewAction` (Zod enums + inferred types).
  - `ProfileId = 'standard' | 'reflow320' | 'zoom400'`; `ProfileVerification = 'verified' | 'emulated_reflow' | 'unsupported'`; `BuildId = 'baseline' | 'cand-01' | 'cand-02' | 'cand-03'`; `CandidateBuildId = Exclude<BuildId,'baseline'>`; `Side = 'baseline' | 'candidate'`; `CaptureStage = 'before' | 'after' | 'failure'`; `RunStage = 'queued' | 'executing' | 'comparing' | 'analyzing' | 'finished'`; `ExplanationProvenance = 'live_ai' | 'saved_ai' | 'deterministic' | 'unavailable'`; `FailureReason = 'target_disabled' | 'target_hidden' | 'target_missing' | 'target_ambiguous' | 'action_timeout' | 'assertion_timeout' | 'navigation_error' | 'browser_error' | 'cancelled'`.
  - `FlowSchema`/`Flow`: `{ schemaVersion: 1, id: string, name: string, task: string, fixtureRef: string, steps: Step[] }`, strict objects. `Step` = discriminated union on `type` of `navigate {path}`, `activate {target}`, `enterText {target, valueRef}`, `checkpoint {label}`, `assertVisible {target}` (other §6.3 step types deferred). `Target` = `{by:'role', role: 'button'|'link'|'heading'|'textbox'|'checkbox', name, exact}` | `{by:'label', text, exact}` | `{by:'testId', value}`. `path` must start with `/` and contain no `://`.
  - `TargetFacts = { matchCount: number; hiddenMatchCount: number; visible: boolean | null; enabled: boolean | null; boundingBox: {x,y,width,height} | null }`.
  - `StepObservation = { stepId; stepType; status: 'passed'|'failed'|'not_executed'; startedAt: string|null; durationMs: number|null; url: string|null; failure: {reason: FailureReason; message: string} | null; targetFacts: TargetFacts | null; artifactIds: string[] }`.
  - `ProfileMeasurement = { innerWidth; innerHeight; outerWidth; outerHeight; devicePixelRatio; visualViewportScale: number|null; screenshotWidth; screenshotHeight; browserVersion: string }`.
  - `ExecutionAttempt = { id; side: Side; buildId: BuildId; origin; status: ExecutionStatus; outcome: TaskOutcome; startedAt; finishedAt: string|null; fixtureSessionId: string|null; observedBuildBefore: string|null; observedBuildAfter: string|null; measurements: ProfileMeasurement|null; steps: StepObservation[]; error: {code; message} | null }`.
  - `ProfilePair = { profileId: ProfileId; verification: ProfileVerification; label: string; baseline: ExecutionAttempt|null; candidate: ExecutionAttempt|null; comparison: ComparisonStatus|null; comparisonNote: string|null }`.
  - `ArtifactRef = { id; runId; kind: 'screenshot'; side: Side; stepId; profileId: ProfileId; stage: CaptureStage; sha256; width; height; contentType: 'image/png'; createdAt }`.
  - `Explanation = { provenance: ExplanationProvenance; status: AnalysisStatus; summary: string|null; analysis: FindingAnalysis|null; model: string|null; promptVersion: string|null; unavailableReason: string|null; validationErrors: string[]; createdAt }`.
  - `Finding = { id; profileId: ProfileId; stepId; comparison: ComparisonStatus; evidenceIds: string[]; explanation: Explanation }`.
  - `CreateRunInputSchema`: `{ candidateBuild: CandidateBuildId; flowId: 'checkout-v1'; profiles: ProfileId[] }` (1–3 items, unique).
  - `Run = { schemaVersion: 1; id; projectId: 'demo'; source: 'live'|'recorded'; status: RunStatus; stage: RunStage; progress: {completedExecutions; totalExecutions}; createdAt; updatedAt; request: CreateRunInput & { flowHash: string }; pairs: ProfilePair[]; artifacts: ArtifactRef[]; findings: Finding[]; error: {code; message} | null }`.
  - `ReviewInputSchema`: `{ disposition: ReviewDisposition; action: ReviewAction; note: string (max 2000, default '') }`; `Review = ReviewInput & { id; findingId; runId; revision: number; createdAt }`.
  - `FindingAnalysisSchema` exactly BUILD_PLAN §10.3 with bounds (title ≤120, summary ≤500, ≤6 observations, ≤4 uncertainties, ≤4 nextChecks, strings ≤600, reject `<`/`>` characters as "no HTML"); `AnalysisResponseSchema = { findings: FindingAnalysis[] (max 1 in P0), noFindingReason: string|null }`.
  - `RunView = { run: Run; reviews: Review[] }` (latest review per finding); `OptionsView = { builds: {id: CandidateBuildId; label: string}[]; profiles: {id: ProfileId; label: string; verification: ProfileVerification}[] }`.

- [ ] **Step 0: Prerequisites.** Confirm with the user before installing pnpm globally (`npm install -g pnpm`). Then `git switch -c phase0-prototype`. Expected: `pnpm --version` prints a version.
- [ ] **Step 1: Scaffold the workspace.** `pnpm-workspace.yaml` packages: `apps/*`, `packages/*`. Root `package.json` `"private": true`, `"type": "module"`, `packageManager` set to the installed pnpm, `engines.node >=22`, scripts `test` (`vitest run`), `typecheck` (`tsc -p tsconfig.json --noEmit`). Workspace packages expose TS source via `"exports": {".": "./src/index.ts"}` (no build step; tsx/Vite/Vitest consume source). `.npmrc`: `save-exact=true`. `.env.example`: `ANTHROPIC_API_KEY=`, `AI_MODEL=` (comment: set from provider docs), `RL_DATA_DIR=data`. Install `typescript tsx vitest @types/node zod` at root/contracts.
- [ ] **Step 2: Write the flow fixture.** `fixtures/flows/checkout-v1.json` = BUILD_PLAN §6.4 example plus `"id": "checkout-v1"`. `fixtures/data/checkout-standard-v1.json` = `{"fullName": "Ada Testperson", "address": "1 Synthetic Way, Testville"}`.
- [ ] **Step 3: Write the failing tests** in `packages/contracts/test/contracts.test.ts`:

```ts
test('checkout flow fixture parses and ends with the success assertion', () => {
  const flow = FlowSchema.parse(readJson('fixtures/flows/checkout-v1.json'));
  expect(flow.steps.at(-1)).toMatchObject({ id: 'success', type: 'assertVisible' });
  expect(flow.steps.map(s => s.id)).toContain('submit');
});
test('flow rejects executable or unknown step types', () => {
  expect(() => FlowSchema.parse(withStep({ id: 'x', type: 'evaluate', script: 'alert(1)' }))).toThrow();
});
test('flow rejects extra properties and absolute navigate URLs', () => {
  expect(() => FlowSchema.parse(withStep({ id: 'x', type: 'checkpoint', label: 'a', force: true }))).toThrow();
  expect(() => FlowSchema.parse(withStep({ id: 'x', type: 'navigate', path: 'https://evil.test/' }))).toThrow();
});
test('create-run input rejects baseline as candidate, empty and duplicate profiles', () => {
  for (const bad of [{ candidateBuild: 'baseline', flowId: 'checkout-v1', profiles: ['standard'] },
                     { candidateBuild: 'cand-02', flowId: 'checkout-v1', profiles: [] },
                     { candidateBuild: 'cand-02', flowId: 'checkout-v1', profiles: ['standard', 'standard'] }])
    expect(CreateRunInputSchema.safeParse(bad).success).toBe(false);
});
test('review input bounds note length and dispositions', () => {
  expect(ReviewInputSchema.safeParse({ disposition: 'confirmed_regression', action: 'fix_before_release', note: 'x'.repeat(2001) }).success).toBe(false);
  expect(ReviewInputSchema.safeParse({ disposition: 'looks_fine', action: 'no_action' }).success).toBe(false);
});
test('finding analysis enforces bounds and no HTML', () => {
  expect(FindingAnalysisSchema.safeParse(validAnalysis({ observations: Array(7).fill(obs) })).success).toBe(false);
  expect(FindingAnalysisSchema.safeParse(validAnalysis({ title: 'x'.repeat(121) })).success).toBe(false);
  expect(FindingAnalysisSchema.safeParse(validAnalysis({ summary: '<b>hi</b>' })).success).toBe(false);
});
```

- [ ] **Step 4: Run** `pnpm vitest run packages/contracts` → FAIL (modules missing).
- [ ] **Step 5: Implement the contracts** listed in Interfaces. No imports of `node:*`, Fastify, React, or Playwright in `packages/contracts`.
- [ ] **Step 6: Run** `pnpm vitest run packages/contracts && pnpm typecheck` → PASS.
- [ ] **Step 7: Write ADR** `docs/decisions/0001-phase0-stack.md`: layout above, file-backed adapters, opaque build IDs, TS-source workspace packages, Node version used, resolved dependency versions (from lockfile), date 2026-10-20.
- [ ] **Step 8: Commit** `feat(contracts): workspace, shared Zod contracts, checkout flow fixture (P0-01)`.

---

### Task 2: Demo store with baseline and three opaque candidate builds (P0-02)

**Files:**
- Create: `apps/demo-store/package.json`, `apps/demo-store/src/{server,builds,pages,sessions,main}.ts`
- Create: `eval/ground-truth/p0-cases.json`, `eval/ground-truth/README.md`
- Test: `apps/demo-store/test/store.test.ts`

**Interfaces:**
- Consumes: `BuildId` from contracts.
- Produces:
  - `buildStoreServer(opts: { role: 'baseline' | 'candidate'; initialBuild: BuildId }): FastifyInstance`.
  - `main.ts`: env `STORE_ROLE`, `PORT`, `HOST=127.0.0.1`; baseline role always serves `baseline`; candidate starts on `cand-01`.
  - Session cookie `rl_fixture_session`; created on first visit if absent (manual checkout works without the API).
  - User routes: `GET /` → 302 `/products`; `GET /products`; `POST /cart/items` (form `productId`) → 303 `/products`; `GET /cart` (link "View cart" in header); `GET /checkout` (cart page "Checkout" is a button in a GET form); `POST /checkout/review` (fields `fullName`, `address`) → 303 `/review`; `GET /review`; `POST /orders` → 303 `/confirmation`; `GET /confirmation` with `<h1>Order confirmed</h1>`.
  - Accessible names exactly as the flow needs: button "Add Canvas Bag to cart" (and "Add Ceramic Mug to cart"), link "View cart", button "Checkout", labels "Full name" and "Address", button "Review order", button "Place order" with class `place-order`, heading "Order confirmed". Products: Canvas Bag $24.00, Ceramic Mug $12.00.
  - Test-only control routes: `GET /__fixture/health` → `{ ok: true, role, build }`; `GET /__fixture/build` → `{ build }`; `PUT /__fixture/build` `{ build: CandidateBuildId }` → 200 on candidate, 409 on baseline, 400 on unknown; `POST /__fixture/sessions` → `{ sessionId, cookieName: 'rl_fixture_session' }` (fresh empty cart); `POST /__fixture/reset` → `{ cleared: number }`.
  - Builds (`builds.ts`, store-internal): `baseline`; `cand-01` = noninteractive spacing/decoration CSS only; `cand-02` = `disabled` on Place order whenever the cart has ≥1 item; `cand-03` = CSS `@media (max-width: 480px) { .place-order { display: none; } }`. Everything is server-rendered HTML forms; no client JS.
  - `eval/ground-truth/p0-cases.json`: `[{ build, expectedByProfile: { standard, reflow320 }, description }]` for the three candidates. README: evaluator-only; never imported by runner/analysis/api/prompts.

- [ ] **Step 1: Write the failing tests** (`fastify.inject`, cookie carried manually):

```ts
test('manual baseline checkout reaches Order confirmed', async () => {
  const s = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
  const html = await checkoutViaForms(s); // add Canvas Bag → cart → checkout → review → POST /orders → GET /confirmation
  expect(html).toContain('<h1>Order confirmed</h1>');
});
test('cand-02 disables Place order with items in cart; baseline does not', async () => {
  expect(placeOrderTag(await reviewPage('cand-02'))).toMatch(/\sdisabled/);
  expect(placeOrderTag(await reviewPage('baseline'))).not.toMatch(/\sdisabled/);
});
test('cand-03 hides Place order only under max-width 480px', async () => {
  expect(await reviewPage('cand-03')).toMatch(/@media \(max-width: 480px\)\s*{\s*\.place-order\s*{\s*display:\s*none/);
  expect(await reviewPage('baseline')).not.toContain('max-width: 480px');
});
test('cand-01 differs from baseline only inside <style>', async () => {
  expect(stripStyle(await reviewPage('cand-01'))).toBe(stripStyle(await reviewPage('baseline')));
  expect(await reviewPage('cand-01')).not.toBe(await reviewPage('baseline'));
});
test('baseline role refuses build changes; candidate validates build id', async () => {
  expect((await putBuild(baselineServer, 'cand-02')).statusCode).toBe(409);
  expect((await putBuild(candidateServer, 'cand-02')).statusCode).toBe(200);
  expect((await putBuild(candidateServer, 'cand-99')).statusCode).toBe(400);
});
test('fixture sessions are isolated and reset clears them', async () => {
  const a = await newSession(s), b = await newSession(s);
  await addToCart(s, a, 'canvas-bag');
  expect(await cartPage(s, b)).not.toContain('Canvas Bag');
  expect((await s.inject({ method: 'POST', url: '/__fixture/reset' })).json().cleared).toBeGreaterThanOrEqual(2);
});
```

- [ ] **Step 2: Run** `pnpm vitest run apps/demo-store` → FAIL.
- [ ] **Step 3: Implement** server, pages (shared layout; one `<style>` block whose content depends on the build), in-memory sessions `Map<sessionId, {cart, shipping, order}>`.
- [ ] **Step 4: Run** tests → PASS.
- [ ] **Step 5: Manual check.** `STORE_ROLE=baseline PORT=4100 pnpm --filter demo-store start`; complete checkout in a browser at `http://127.0.0.1:4100`. Expected: Order confirmed page.
- [ ] **Step 6: Commit** `feat(demo-store): baseline and opaque candidate builds with fixture control (P0-02)`.

---

### Task 3: Runner — flow interpreter, profiles, evidence capture (P0-03, P0-04)

**Files:**
- Create: `packages/runner/package.json`, `packages/runner/src/{index,profiles,execute,targets,egress,png,hash}.ts`
- Test: `packages/runner/test/execute.test.ts` (starts real store servers on `127.0.0.1:0`), `packages/runner/test/units.test.ts`

**Interfaces:**
- Consumes: `Flow`, `StepObservation`, `ExecutionStatus`, `TaskOutcome`, `ProfileMeasurement`, `TargetFacts`, `FailureReason`, `CaptureStage`, `ProfileId` from contracts.
- Produces:
  - `PROFILES: Record<ProfileId, { id; label: string; verification: ProfileVerification; viewport: {width; height} | null }>` with labels: standard `Standard pointer · 1280×960 viewport · 100% zoom`; reflow320 `Reflow emulation · 320×240 CSS-px viewport · 100% zoom (not native browser zoom)`; zoom400 `Native 400% browser zoom — not verified; not executed`, viewport `null`, verification `unsupported`.
  - `flowHash(flow: Flow): string` — sha256 hex of canonical (sorted-key) JSON.
  - `isAllowedRequest(url: string, origin: string): boolean` — true only for an exact origin match (scheme+host+port); `data:`/`about:` allowed.
  - `executeFlow(opts: ExecuteOptions): Promise<ExecutionResult>` where
    `ExecuteOptions = { browser: Browser; flow: Flow; values: Record<string, string>; profileId: 'standard' | 'reflow320'; origin: string; session: { cookieName: string; sessionId: string }; capture: (shot: { stepId: string; stage: CaptureStage; png: Buffer }) => Promise<string>; signal: AbortSignal; timeouts?: Partial<{ navigationMs; actionMs; executionMs }> }` and
    `ExecutionResult = { status: ExecutionStatus; outcome: TaskOutcome; steps: StepObservation[]; measurements: ProfileMeasurement | null; error: { code: string; message: string } | null }`.
  - `valueRef` `fixture.<key>` resolves from `values`; unknown key → step fails `browser_error` (config error), never types `undefined`.
- Failure classification (the decisions the implementer cannot make alone):
  - Targets: `role` → `page.getByRole(role, { name, exact })`; `label` → `page.getByLabel(text, { exact })`. Wait up to `actionMs` for the locator to be visible, then act with `actionMs` timeout, no `force`.
  - On failure collect `TargetFacts` (`hiddenMatchCount` via `includeHidden: true` for role targets). Reason: visible count 0 & hidden ≥1 → `target_hidden`; both 0 → `target_missing`; visible count >1 → `target_ambiguous`; count 1 & `enabled === false` → `target_disabled`; otherwise `action_timeout`. `assertVisible` timeout → `assertion_timeout`. Navigation/connection error → `navigation_error`. Anything else → `browser_error`. Abort → `cancelled`.
  - Outcome: `target_disabled|target_hidden|action_timeout|assertion_timeout` → `finished`/`blocked`; `target_missing|target_ambiguous` → `finished`/`inconclusive` (flow compatibility); `navigation_error|browser_error` → `infrastructure_error`/`inconclusive`; `cancelled` → `cancelled`/`inconclusive` (or `not_executed` if no step ran). All steps passed → `finished`/`completed`. Remaining steps → `not_executed`.
  - Captures (viewport screenshots only): `before` for `activate` steps, `after` for every passed step, `failure` for the failed step. Measurements taken after the first navigation via `page.evaluate` + `browser.version()` + PNG IHDR of the first screenshot.
  - Fresh `browser.newContext({ viewport, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'UTC' })` per execution with the session cookie; `context.route('**/*')` aborts disallowed origins.

- [ ] **Step 1: Write the failing tests** (`execute.test.ts`, one shared Chromium launch; helper `run(build, profileId)` sets the candidate build, creates a session, executes):

```ts
test('baseline standard completes and captures before/after shots', async () => {
  const r = await run('baseline', 'standard');
  expect(r).toMatchObject({ status: 'finished', outcome: 'completed', error: null });
  expect(r.steps.every(s => s.status === 'passed')).toBe(true);
  expect(stagesFor(r, 'submit')).toEqual(['before', 'after']);
});
test('cand-02 is blocked at submit by a disabled control', async () => {
  const r = await run('cand-02', 'standard');
  expect(r.outcome).toBe('blocked');
  expect(step(r, 'submit')).toMatchObject({ status: 'failed', failure: { reason: 'target_disabled' }, targetFacts: { matchCount: 1, enabled: false } });
  expect(step(r, 'success').status).toBe('not_executed');
  expect(stagesFor(r, 'submit')).toContain('failure');
});
test('cand-01 benign build completes', async () => {
  expect((await run('cand-01', 'standard')).outcome).toBe('completed');
});
test('cand-03 completes at standard and is blocked by a hidden control at reflow320', async () => {
  expect((await run('cand-03', 'standard')).outcome).toBe('completed');
  const r = await run('cand-03', 'reflow320');
  expect(step(r, 'submit')).toMatchObject({ failure: { reason: 'target_hidden' }, targetFacts: { matchCount: 0, hiddenMatchCount: 1 } });
  expect(r.measurements?.innerWidth).toBe(320);
});
test('baseline reflow320 completes', async () => {
  expect((await run('baseline', 'reflow320')).outcome).toBe('completed');
});
test('stopped server yields infrastructure_error, not blocked', async () => {
  const r = await executeAgainst('http://127.0.0.1:' + unusedPort, 'standard');
  expect(r).toMatchObject({ status: 'infrastructure_error', outcome: 'inconclusive' });
  expect(step(r, 'open').failure?.reason).toBe('navigation_error');
  expect(r.steps.slice(1).every(s => s.status === 'not_executed')).toBe(true);
});
test('pre-aborted signal executes nothing', async () => {
  const r = await run('baseline', 'standard', AbortSignal.abort());
  expect(r.status).toBe('cancelled');
  expect(r.steps.every(s => s.status === 'not_executed')).toBe(true);
});
```

`units.test.ts`: `isAllowedRequest('http://127.0.0.1:4101/x','http://127.0.0.1:4101')` true; `'http://127.0.0.1:4100/x'` false; `'https://example.com'` false; `flowHash` equal for key-reordered copies, different after editing a step name; `PROFILES.zoom400.verification === 'unsupported'`; `PROFILES.reflow320.label` contains `not native browser zoom`.

- [ ] **Step 2: Install** `playwright` in `packages/runner`; `pnpm --filter @releaselens/runner exec playwright install chromium`. **Run** tests → FAIL.
- [ ] **Step 3: Implement** `profiles.ts`, `hash.ts`, `egress.ts`, `png.ts` (`pngSize(buf): {width; height}` from IHDR), `targets.ts` (`resolveTarget`, `collectFacts`, `classifyFailure`), `execute.ts`.
- [ ] **Step 4: Run** `pnpm vitest run packages/runner` → PASS.
- [ ] **Step 5: Commit** `feat(runner): checkout replay, failure classification, profile measurements, evidence capture (P0-03, P0-04)`.

---

### Task 4: Local adapters — FileRunRepository, LocalArtifactStore, InProcessDispatcher (P0-01, P0-05)

**Files:**
- Create: `apps/api/package.json`, `apps/api/src/ports.ts`, `apps/api/src/adapters/{file-run-repository,local-artifact-store,in-process-dispatcher,atomic}.ts`
- Test: `apps/api/test/adapters.test.ts`

**Interfaces:**
- Consumes: `Run`, `Review`, `ReviewInput`, `ArtifactRef`, `CaptureStage`, `Side`, `ProfileId`, `CreateRunInput` from contracts.
- Produces (`ports.ts`):

```ts
type CreateRun = { request: Run['request']; pairs: ProfilePair[] };
type RunPatch = (current: Run) => Run;          // applied by the run's serialized writer
interface RunRepository {
  create(input: CreateRun): Promise<Run>;       // status 'queued', stage 'queued', source 'live'
  get(id: string): Promise<Run | null>;
  list(): Promise<Run[]>;                        // newest first
  update(id: string, patch: RunPatch): Promise<Run>;
  appendReview(runId: string, findingId: string, input: ReviewInput): Promise<Review>; // revision = previous + 1 for that finding
  listReviews(runId: string): Promise<Review[]>;
  findRunIdByFindingId(findingId: string): Promise<string | null>;
  recoverInterrupted(): Promise<string[]>;       // returns affected run IDs
}
type ArtifactInput = { runId: string; side: Side; stepId: string; profileId: ProfileId; stage: CaptureStage; png: Buffer };
interface ArtifactStore {
  put(input: ArtifactInput): Promise<ArtifactRef>;
  get(id: string): Promise<{ ref: ArtifactRef; bytes: Buffer } | null>;
}
interface JobDispatcher {
  enqueue(runId: string): Promise<void>;
  cancel(runId: string): Promise<'aborted' | 'dequeued' | 'not_found'>;
}
type JobHandler = (runId: string, signal: AbortSignal) => Promise<void>;
```

  - `new FileRunRepository(dataDir)`, `new LocalArtifactStore(dataDir)`, `new InProcessDispatcher(handler: JobHandler)` (exactly one running job; FIFO queue).
  - `writeJsonAtomic(path, value)` in `atomic.ts`. `migrateManifest(raw: unknown): Run` — accepts `schemaVersion: 1`, throws `UnsupportedManifestVersion` otherwise.
  - Artifact IDs: `art_` + `randomUUID()`; lookup via an in-memory index rebuilt at construction from `data/runs/*/artifacts/index.jsonl`; `get` validates the ID against `/^art_[0-9a-f-]{36}$/` before any lookup.
  - `recoverInterrupted`: runs with status `queued|running|cancelling` → executions not yet finished become `infrastructure_error`/`inconclusive` with `error.code 'interrupted'` and their unrun steps `not_executed`; run status `partial` if any pair has a `comparison`, else `failed`; `run.error = { code: 'interrupted', message: 'The API restarted while this run was in progress.' }`; stage `finished`.

- [ ] **Step 1: Write the failing tests:**

```ts
test('create/get round-trips and survives a new repository instance', ...);
test('50 concurrent updates are serialized and leave no .tmp files', async () => {
  await Promise.all(range(50).map(() => repo.update(id, r => ({ ...r, progress: { ...r.progress, completedExecutions: r.progress.completedExecutions + 1 } }))));
  expect((await new FileRunRepository(dir).get(id))!.progress.completedExecutions).toBe(50);
  expect(globSync(`${dir}/runs/${id}/*.tmp`)).toEqual([]);
});
test('reviews append with increasing revisions and persist across restart', async () => {
  await repo.appendReview(id, 'f1', { disposition: 'needs_investigation', action: 'investigate', note: '' });
  const r2 = await repo.appendReview(id, 'f1', { disposition: 'confirmed_regression', action: 'fix_before_release', note: '<img src=x onerror=alert(1)>' });
  expect(r2.revision).toBe(2);
  const reopened = new FileRunRepository(dir);
  expect((await reopened.listReviews(id)).map(r => r.revision)).toEqual([1, 2]);
  expect((await reopened.listReviews(id))[1].note).toBe('<img src=x onerror=alert(1)>');
});
test('findRunIdByFindingId works after restart', ...);
test('recoverInterrupted marks running runs failed/interrupted and leaves completed runs alone', ...);
test('unknown manifest schemaVersion is rejected, not silently coerced', ...);
test('artifact put/get round-trips bytes and sha256, survives restart', ...);
test('artifact get rejects path-like and unknown IDs', async () => {
  for (const bad of ['../../etc/passwd', '..%2F..%2Fetc%2Fpasswd', 'art_../x', 'art_' + randomUUID()])
    expect(await store.get(bad)).toBeNull();
});
test('dispatcher runs one job at a time in FIFO order', async () => {
  // handler records start/end; enqueue a, b → events: start a, end a, start b, end b
});
test('cancel aborts the running job and dequeues a queued one', async () => {
  // a blocks until signal aborts; b queued → cancel(b) === 'dequeued' (handler never called for b); cancel(a) === 'aborted'
});
```

- [ ] **Step 2: Run** `pnpm vitest run apps/api/test/adapters.test.ts` → FAIL.
- [ ] **Step 3: Implement** ports and adapters.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(api): file-backed run repository, artifact store, one-slot dispatcher (P0-05)`.

---

### Task 5: Comparison rules, deterministic summary, run orchestrator (P0-05)

**Files:**
- Create: `packages/analysis/package.json`, `packages/analysis/src/{index,compare,evidence,deterministic}.ts`
- Create: `apps/api/src/{fixture-client,run-job,explainer}.ts`
- Test: `packages/analysis/test/compare.test.ts`, `apps/api/test/run-job.test.ts`, `apps/api/test/integrity.test.ts`

**Interfaces:**
- Consumes: Tasks 1–4 (`executeFlow`, `PROFILES`, `flowHash`, `RunRepository`, `ArtifactStore`, store control routes).
- Produces:
  - `classifyPair(baseline: ExecutionAttempt, candidate: ExecutionAttempt): { comparison: ComparisonStatus; note: string | null }`:
    | baseline | candidate | result |
    |---|---|---|
    | any `infrastructure_error`/`cancelled` | — | `inconclusive`, note `infrastructure` |
    | — | any `infrastructure_error`/`cancelled` | `inconclusive`, note `infrastructure` |
    | observed build before ≠ after on either side | — | `inconclusive`, note `deployment_changed` |
    | `completed` | `blocked` | `observed_regression` |
    | `completed` | `completed` | `no_detected_regression` |
    | `blocked` | `blocked`, same failed step | `preexisting_failure` |
    | `blocked` | `completed` | `improvement` |
    | either `inconclusive` (flow compatibility) | | `inconclusive`, note `flow_compatibility` |
    | anything else | | `inconclusive`, note `unclassified` |
  - Evidence IDs: observations `obs:<attemptId>:<stepId>`; screenshots use their `art_…` ID.
  - `buildEvidenceBundle(run: Run, pair: ProfilePair, stepId: string): EvidenceBundle` where `EvidenceBundle = { task: string; profileLabel: string; baselineOutcome: TaskOutcome; candidateOutcome: TaskOutcome; failedStepId: string; items: { id: string; kind: 'observation' | 'screenshot'; side: Side; stepId: string; text: string }[]; imageIds: string[] }`. Images: candidate `before`+`failure` of the failed step, baseline `before`+`after` of the same step. Never a later baseline step as the aligned image.
  - `deterministicSummary(bundle: EvidenceBundle, failure: StepObservation): string` — states what the candidate could not do, the failure reason with facts (e.g. "found 1 'Place order' button; it stayed disabled for 8 000 ms"), that the baseline completed the same step and reached the success assertion, and that later candidate steps were not executed. Each sentence ends with `[evidence-id]` references.
  - `type Explainer = (input: { run: Run; pair: ProfilePair; finding: Pick<Finding,'id'|'stepId'|'evidenceIds'>; bundle: EvidenceBundle; readImage: (id: string) => Promise<Buffer> }) => Promise<Explanation>`.
  - `deterministicExplainer: Explainer` → `{ provenance: 'deterministic', status: 'unavailable', unavailableReason: 'not_configured', summary: deterministicSummary(...) }`.
  - `FixtureClient`: `health(origin): Promise<{ ok: boolean; build: string | null }>`, `setBuild(origin, build): Promise<void>`, `getBuild(origin): Promise<string | null>`, `createSession(origin): Promise<{ sessionId; cookieName }>`.
  - `createRunJob(deps: { repo: RunRepository; artifacts: ArtifactStore; fixtures: FixtureClient; explain: Explainer; launchBrowser: () => Promise<Browser>; origins: { baseline: string; candidate: string }; flow: Flow; values: Record<string,string> }): JobHandler`. Sequence per supported pair: baseline then candidate (health → `setBuild` for candidate → `getBuild` before → `createSession` → `executeFlow` → `getBuild` after → persist attempt + increment progress). Then stage `comparing` (`classifyPair`; one `Finding` per `observed_regression` or `preexisting_failure`, ID `fnd_<uuid>`, at the failed candidate step), stage `analyzing` (`explain` per finding; errors become `unavailable`, never thrown out of the job), stage `finished`. Final status: `cancelled` if aborted; `failed` if every executed attempt was `infrastructure_error`; `partial` if any pair is unsupported or inconclusive-for-infrastructure; else `completed`. Unsupported pairs (`zoom400`) are created with `baseline: null, candidate: null, comparison: null` and excluded from `totalExecutions`.

- [ ] **Step 1: Write the failing tests.** `compare.test.ts`: one `test.each` row per table line above. `run-job.test.ts` (real stores on ephemeral ports, real Chromium, temp data dir, `deterministicExplainer`):

```ts
test('cand-02 standard: observed regression with deterministic explanation citing real evidence', async () => {
  const run = await runToEnd({ candidateBuild: 'cand-02', profiles: ['standard'] });
  expect(run).toMatchObject({ status: 'completed', stage: 'finished', progress: { completedExecutions: 2, totalExecutions: 2 } });
  expect(run.pairs[0].comparison).toBe('observed_regression');
  const f = run.findings[0];
  expect(f).toMatchObject({ stepId: 'submit', explanation: { provenance: 'deterministic', status: 'unavailable' } });
  const known = new Set([...run.artifacts.map(a => a.id), ...observationIds(run)]);
  expect(f.evidenceIds.every(id => known.has(id))).toBe(true);
});
test('cand-01 benign: completed, no findings', ...);  // comparison 'no_detected_regression', findings []
test('cand-03: standard clean, reflow320 regression labelled as emulation', ...); // pairs[1].verification 'emulated_reflow', label contains 'not native browser zoom'
test('zoom400 requested: unsupported pair, never executed, run partial', ...);
test('candidate store down: inconclusive, no regression finding, run partial', ...);
test('candidate build flips during execution: inconclusive deployment_changed', ...); // FixtureClient wrapper returns a different getBuild() after execution
test('cancel mid-run keeps completed baseline evidence and marks run cancelled', ...);
```

`integrity.test.ts`: no file under `packages/runner/src`, `packages/analysis/src`, `apps/api/src`, `prompts/` contains the string `ground-truth`; no file under `packages/runner/src` contains `force: true`, `.focus(`, `dispatchEvent(` or `.evaluate(` that writes to the DOM (the only allowed `evaluate` calls are the read-only measurement and facts helpers, which the test allow-lists by function name).

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `compare.ts`, `evidence.ts`, `deterministic.ts`, `fixture-client.ts`, `explainer.ts` (exports `deterministicExplainer`), `run-job.ts`.
- [ ] **Step 4: Run** `pnpm vitest run packages/analysis apps/api` → PASS.
- [ ] **Step 5: Commit** `feat(api): comparison rules, evidence bundle, deterministic summary, run job (P0-05)`.

---

### Task 6: HTTP API (P0-05, P0-08)

**Files:**
- Create: `apps/api/src/{server,config,main}.ts`, `apps/api/src/routes/{runs,artifacts,reviews,health,options}.ts`
- Test: `apps/api/test/api.test.ts`

**Interfaces:**
- Consumes: Tasks 4–5.
- Produces:
  - `loadConfig(env): { host: '127.0.0.1'; port: 3001; dataDir: string; origins: { baseline: 'http://127.0.0.1:4100'; candidate: 'http://127.0.0.1:4101' } }` (ports overridable by env for tests).
  - `buildServer(deps: { repo; artifacts; dispatcher; fixtures; config }): FastifyInstance`.
  - Routes (errors are `{ error: { code: string; message: string } }`):
    - `GET /api/v1/options` → `OptionsView` (labels "Candidate build 01"…, profile labels/verification from `PROFILES`).
    - `POST /api/v1/projects/demo/runs` → 400 `validation_error` | 202 `{ runId }` (computes `flowHash`, creates pairs, enqueues).
    - `GET /api/v1/runs` → `{ runs: Run[] }` (newest first, max 20).
    - `GET /api/v1/runs/:id` → `RunView` | 404 `not_found`.
    - `POST /api/v1/runs/:id/cancel` → 202 | 404 | 409 `not_cancellable` (terminal runs). Queued run cancelled directly to `cancelled`.
    - `GET /api/v1/artifacts/:id/download` → 200 `image/png`, `cache-control: private, max-age=3600`, `x-content-type-options: nosniff` | 404.
    - `POST /api/v1/findings/:id/reviews` → 201 `Review` | 400 | 404.
    - `GET /health/ready` → 200 `{ api: 'ok', baseline: 'ok', candidate: 'ok' }` | 503 with the failing side `'down'`.
  - `main.ts`: `recoverInterrupted()` before `listen({ host: '127.0.0.1', port })`; launches Chromium per job via `chromium.launch()`; explainer from Task 7 once available (deterministic until then).

- [ ] **Step 1: Write the failing tests** (`app.inject`; real stores; temp data dir):

```ts
test('rejects invalid run requests', async () => {
  expect((await post('/api/v1/projects/demo/runs', { candidateBuild: 'cand-99', flowId: 'checkout-v1', profiles: ['standard'] })).statusCode).toBe(400);
});
test('create → poll → report with finding → review → restart → review still there', async () => {
  const { runId } = (await post(runsUrl, { candidateBuild: 'cand-02', flowId: 'checkout-v1', profiles: ['standard'] })).json();
  const view = await pollUntilTerminal(runId);
  const findingId = view.run.findings[0].id;
  expect((await post(`/api/v1/findings/${findingId}/reviews`, { disposition: 'confirmed_regression', action: 'fix_before_release', note: 'Seen' })).statusCode).toBe(201);
  const restarted = buildServer(freshDeps(sameDataDir));
  expect((await restarted.inject(`/api/v1/runs/${runId}`)).json().reviews[0]).toMatchObject({ disposition: 'confirmed_regression', revision: 1 });
});
test('review validation: oversize note 400, bad disposition 400, unknown finding 404', ...);
test('artifact download serves registered bytes and 404s path-like IDs', async () => {
  const ref = view.run.artifacts[0];
  const res = await app.inject(`/api/v1/artifacts/${ref.id}/download`);
  expect(res.headers['content-type']).toBe('image/png');
  expect(sha256(res.rawPayload)).toBe(ref.sha256);
  expect((await app.inject('/api/v1/artifacts/..%2F..%2Fetc%2Fpasswd/download')).statusCode).toBe(404);
});
test('second run is queued while the first runs', async () => {
  const a = await createRun('cand-02'); const b = await createRun('cand-01');
  expect((await getRun(b)).run.status).toBe('queued');
  await pollUntilTerminal(a); await pollUntilTerminal(b);
});
test('cancel: 409 on a finished run, 202 then cancelled on a running run', ...);
test('/health/ready is 503 when the candidate store is down', ...);
test('config binds loopback only', () => expect(loadConfig({}).host).toBe('127.0.0.1'));
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** server, routes, config, main.
- [ ] **Step 4: Run** `pnpm vitest run apps/api` → PASS.
- [ ] **Step 5: Manual gate P0.2.** Start both stores and the API; `curl -X POST 127.0.0.1:3001/api/v1/projects/demo/runs -H 'content-type: application/json' -d '{"candidateBuild":"cand-02","flowId":"checkout-v1","profiles":["standard"]}'`; poll `GET /api/v1/runs/<id>`. Expected: `observed_regression` with real PNGs under `data/runs/<id>/artifacts/`. Repeat with `cand-01` → `no_detected_regression`. Record run IDs.
- [ ] **Step 6: Commit** `feat(api): runs, artifacts, reviews, health endpoints (P0-05, P0-08)`.

---

### Task 7: Live AI explanation with grounding validation (P0-07)

**Files:**
- Create: `prompts/finding-analysis/v1/system.txt` (BUILD_PLAN §10.4 system prompt verbatim), `prompts/finding-analysis/v1/user.txt` (§10.4 user template verbatim)
- Create: `packages/analysis/src/{provider,anthropic-provider,prompt,validate,explain}.ts`
- Modify: `apps/api/src/explainer.ts` (add `createExplainerFromEnv`), `apps/api/src/main.ts`
- Create: `scripts/analysis-smoke.ts` (one live call against a saved real run; only when a key is present)
- Test: `packages/analysis/test/{validate,explain}.test.ts`

**Interfaces:**
- Consumes: `EvidenceBundle`, `Explainer`, `deterministicExplainer`, `FindingAnalysisSchema`, `AnalysisResponseSchema`.
- Produces:
  - `interface AnalysisProvider { readonly model: string; analyze(req: { system: string; user: string; images: { id: string; png: Buffer }[]; signal: AbortSignal }): Promise<{ raw: unknown; usage: { inputTokens: number; outputTokens: number } | null }> }`.
  - `AnthropicProvider(apiKey: string, model: string)` — vision input with each image preceded by a text block naming its evidence ID; structured JSON output matching `AnalysisResponseSchema`; 45 s timeout, one retry on transient errors only.
  - `renderPrompt(bundle: EvidenceBundle, flowHash: string): { system: string; user: string; promptVersion: 'finding-analysis/v1' }`.
  - `validateAnalysis(raw: unknown, ctx: { bundle: EvidenceBundle; stepId: string; profileId: ProfileId }): { ok: true; analysis: FindingAnalysis } | { ok: false; errors: string[] }` — schema; every `evidenceIds`/`codeEvidenceIds` entry ∈ bundle item/image IDs; `stepId`/`profileId` match; `suggestedCause` must be `null` (no diff in P0); if candidate outcome is `blocked`, `proposedImpact` may not be `none`.
  - `createLiveExplainer(provider, saveModelCall: (runId: string, findingId: string, record: ModelCallRecord) => Promise<void>): Explainer` (API wires it to `data/runs/<runId>/model-calls/<findingId>.json`) → valid: `{ provenance: 'live_ai', status: 'complete', analysis, summary: analysis.summary, model }`; invalid: `{ provenance: 'unavailable', status: 'invalid', validationErrors }`; provider error/timeout: `{ provenance: 'unavailable', status: 'unavailable', unavailableReason: 'provider_error' }`. `ModelCallRecord = { model; promptVersion; system; user; imageIds; imageSha256: string[]; raw: unknown | null; error: string | null; validation: string[]; usage; elapsedMs; createdAt }`.
  - `createExplainerFromEnv(env, saveModelCall): Explainer` — no `ANTHROPIC_API_KEY` → `deterministicExplainer`; key without `AI_MODEL` → explainer returning `{ provenance: 'unavailable', status: 'unavailable', unavailableReason: 'AI_MODEL not configured' }`; both → live.

- [ ] **Step 1: Load the `claude-api` skill.** Take the SDK call shape for image input + structured JSON output and a current vision-capable model ID from it; put that model ID in `.env.example` as a comment and in ADR 0001. Install `@anthropic-ai/sdk` in `packages/analysis`.
- [ ] **Step 2: Write the failing tests** with a test-only `FakeProvider` (lives in `test/`, never exported from `src/`):

```ts
test('valid grounded response → live_ai, complete, model recorded', ...);
test('response citing an evidence ID not in the bundle → invalid, raw preserved, AI unavailable shown', async () => {
  const e = await explain(fakeReturning(analysisCiting('obs:fake:123')));
  expect(e).toMatchObject({ provenance: 'unavailable', status: 'invalid' });
  expect(savedRecord.raw).toEqual(analysisCiting('obs:fake:123'));
  expect(e.validationErrors.join(' ')).toContain('obs:fake:123');
});
test('suggestedCause without code evidence → invalid', ...);
test('stepId mismatch → invalid', ...);
test('blocked candidate with proposedImpact none → invalid', ...);
test('provider throws → unavailable; pair comparison unchanged', ...);
test('no key → deterministic; key without model → unavailable with reason', ...);
test('saved model-call record never contains the API key', ...);  // JSON.stringify(record) excludes the fake key string
test('prompt contains no ground-truth description text', async () => {
  const truth = readJson('eval/ground-truth/p0-cases.json'); // test-side read only
  const { user, system } = renderPrompt(bundleFor('cand-02'), 'hash');
  for (const c of truth) expect(user + system).not.toContain(c.description);
});
```

- [ ] **Step 3: Run** → FAIL. **Step 4: Implement.** **Step 5: Run** `pnpm vitest run packages/analysis apps/api` → PASS.
- [ ] **Step 6: Live check (conditional).** If `ANTHROPIC_API_KEY` and `AI_MODEL` are set: `pnpm tsx scripts/analysis-smoke.ts <runId>` and record model, validation result and elapsed time in BUILD_STATUS. If not set: record "live AI integration implemented but not verified against the provider" — do not call it complete.
- [ ] **Step 7: Commit** `feat(analysis): grounded live explanation with provenance and failure states (P0-07)`.

---

### Task 8: Web UI — form, progress, report, evidence, review (P0-06, P0-08)

**Files:**
- Create: `apps/web/{package.json,index.html,vite.config.ts}`, `apps/web/src/{main.tsx,App.tsx,api.ts,styles.css}`, `apps/web/src/pages/{NewComparison,RunReport}.tsx`, `apps/web/src/components/{StepTimeline,EvidencePair,ObservationPanel,ExplanationPanel,ReviewPanel,CoverageSummary}.tsx`
- Test: `apps/web/test/components.test.tsx` (Vitest jsdom + Testing Library; fixtures are typed `RunView` objects built in the test file, labelled as test data)

**Interfaces:**
- Consumes: `RunView`, `OptionsView`, `Review`, `ReviewInput` types; API routes from Task 6.
- Produces:
  - Vite dev server `127.0.0.1:3000`, proxy `/api` and `/health` → `http://127.0.0.1:3001`. Routing by `location.pathname`: `/` (NewComparison + recent runs), `/runs/:id` (RunReport); `history.pushState` on navigation.
  - `api.ts`: `getOptions()`, `createRun(input)`, `getRun(id)`, `listRuns()`, `cancelRun(id)`, `saveReview(findingId, input)`, `artifactUrl(id)`.
  - RunReport polls `getRun` every 1 000 ms until status ∉ {queued, running, cancelling}; shows stage name and `completedExecutions / totalExecutions` (no percentage bar); Cancel button while active.
  - Report order (PROTOTYPE §5): identity (baseline, "Candidate build NN", flow hash, profile label + verification) → per-pair task outcomes → StepTimeline → EvidencePair → ObservationPanel → ExplanationPanel → ReviewPanel; `CoverageSummary` at top.
  - `ExplanationPanel` labels (exact): deterministic → `Deterministic evidence summary — live AI analysis not configured.`; `unavailable` → `AI explanation unavailable` + reason; `live_ai` → `Live AI explanation · {model}`; `saved_ai` → `Saved AI output (recorded run)`. Observations list evidence IDs as links that scroll to the matching screenshot/step.
  - `ReviewPanel`: radio groups Disposition (Confirmed regression, False alarm, Acceptable change, Needs investigation) and Action (Fix before release, Backlog, No action, Investigate), note textarea (maxLength 2000), Save; shows `Saved revision {n} at {local time}`; preloads the latest review. Separate from the explanation panel.
  - `CoverageSummary`: `No regression detected in {n} completed comparison(s)` when no findings and every supported pair compared; unsupported pairs listed as `Not executed — unsupported`; inconclusive pairs listed as inconclusive with their note; run `source: 'recorded'` shows a banner `Recorded run from {date} — not a live execution`.
  - Accessibility: every control labelled, fieldsets with legends, visible focus outline, status text as well as color, images with alt text naming side/step/stage/profile.

- [ ] **Step 1: Install** `react react-dom` and dev `vite @vitejs/plugin-react @types/react @types/react-dom jsdom @testing-library/react @testing-library/user-event` in `apps/web`.
- [ ] **Step 2: Write the failing tests:**

```ts
test.each([
  ['deterministic', 'Deterministic evidence summary — live AI analysis not configured.'],
  ['unavailable', 'AI explanation unavailable'],
])('explanation provenance %s is labelled', ...);
test('live explanation shows the model id', ...);
test('timeline shows Not executed after the failure and never Passed for it', () => {
  render(<StepTimeline attempt={blockedAtSubmit} />);
  expect(within(row('success')).getByText('Not executed')).toBeInTheDocument();
  expect(within(row('success')).queryByText(/passed/i)).toBeNull();
});
test('evidence pair aligns the failed step, not a later baseline success screen', () => {
  render(<EvidencePair run={regressionRun} pair={regressionRun.pairs[0]} stepId="submit" />);
  const srcs = screen.getAllByRole('img').map(i => i.getAttribute('src'));
  expect(srcs).toContain(artifactUrl(candFailureShot.id));
  expect(srcs).toContain(artifactUrl(baseBeforeSubmitShot.id));
  expect(srcs).not.toContain(artifactUrl(baseAfterSuccessShot.id));
  expect(screen.getByText('Baseline transition (after this step)')).toBeInTheDocument();
});
test('benign run says No regression detected, never safe', ...);
test('unsupported zoom pair reads Not executed — unsupported', ...);
test('review panel saves and shows the revision; note HTML renders as text', ...);
```

- [ ] **Step 3: Run** `pnpm vitest run apps/web` → FAIL. **Step 4: Implement.** **Step 5: Run** → PASS; `pnpm typecheck` → PASS.
- [ ] **Step 6: Manual gate P0.3.** With stores + API + web running, open `http://127.0.0.1:3000`, run Candidate build 02 / Standard, save a review, reload → review still shown. Run Candidate build 01 → "No regression detected in 1 completed comparison".
- [ ] **Step 7: Commit** `feat(web): comparison form, progress, report, evidence viewer, review controls (P0-06, P0-08)`.

---

### Task 9: Startup, reset, and the prototype test command (P0-01, P0-10)

**Files:**
- Create: `scripts/dev-prototype.mjs`, `scripts/demo-reset.mjs`, `scripts/lib/wait-for.mjs`, `playwright.config.ts`, `e2e/prototype.spec.ts`
- Modify: root `package.json` scripts

**Interfaces:**
- Produces root scripts:
  - `dev:prototype` → `node scripts/dev-prototype.mjs`: spawns baseline store (4100), candidate store (4101), API (3001, `tsx watch`), web (3000); waits for `/__fixture/health` ×2, `/health/ready`, and the web root (60 s budget each); prints the four URLs; on Ctrl-C or any child exit, stops all children and exits non-zero if a child failed.
  - `demo:reset` → `node scripts/demo-reset.mjs [--delete-runs]`: `POST /__fixture/reset` on both stores (reports "not running" per store instead of failing), resets candidate build to `cand-01`; `--delete-runs` removes `data/runs/*` and prints the count. Without the flag no run data is touched.
  - `test:prototype` → `vitest run && playwright test`.
  - `e2e:install` → `playwright install chromium`.
- `playwright.config.ts`: `webServer` runs `pnpm dev:prototype` with `RL_DATA_DIR=.e2e-data` (gitignored), `url: http://127.0.0.1:3000`, `reuseExistingServer: false`, timeout 120 s.

- [ ] **Step 1: Write the failing E2E test** `e2e/prototype.spec.ts`:

```ts
test('regression → review → reload keeps the review', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Candidate build').selectOption({ label: 'Candidate build 02' });
  await page.getByRole('checkbox', { name: /Standard pointer/ }).check();
  await page.getByRole('button', { name: 'Run comparison' }).click();
  await expect(page.getByText('Observed regression')).toBeVisible({ timeout: 90_000 });
  for (const img of await page.getByRole('img').all()) expect(await img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByText(/Deterministic evidence summary|Live AI explanation|AI explanation unavailable/)).toBeVisible();
  await page.getByRole('radio', { name: 'Confirmed regression' }).check();
  await page.getByRole('radio', { name: 'Fix before release' }).check();
  await page.getByLabel('Note').fill('Place order cannot be used.');
  await page.getByRole('button', { name: 'Save review' }).click();
  await expect(page.getByText(/Saved revision 1/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Confirmed regression' })).toBeChecked();
});
test('benign control shows no detected regression', async ({ page }) => { /* Candidate build 01 → 'No regression detected in 1 completed comparison' */ });
```

- [ ] **Step 2: Run** `pnpm playwright test` → FAIL (no scripts yet).
- [ ] **Step 3: Implement** the scripts and config; add `.e2e-data/` to `.gitignore`.
- [ ] **Step 4: Run** `pnpm test:prototype` → all Vitest suites and both E2E tests PASS. Run `pnpm demo:reset` with stores up and down; check the printed output matches the behavior above.
- [ ] **Step 5: Commit** `feat: dev:prototype, demo:reset, test:prototype with UI end-to-end test (P0-01, P0-10)`.

---

### Task 10: Native 400% zoom capability spike (P0-04, P0-09)

**Files:**
- Create: `extensions/zoom-control/{manifest.json,background.js}`, `scripts/spike-zoom.ts`, `docs/decisions/0002-native-zoom-spike.md`, `docs/decisions/evidence/zoom-spike-<timestamp>.json`

**Interfaces:**
- Produces: `pnpm spike:zoom` → writes the evidence JSON and exits 0 only if every check passes. Does **not** change `PROFILES.zoom400` (integration is P1-01).
- Method (BUILD_PLAN §8.2): `chromium.launchPersistentContext(tmpDir, { channel: 'chromium', headless: true, viewport: null, args: ['--window-size=1280,960', '--disable-extensions-except=<ext>', '--load-extension=<ext>'] })`; get the extension service worker; set zoom with `chrome.tabs.setZoom(tabId, 4.0)` on the tab whose URL matches the store origin (not "active tab"); read `chrome.tabs.getZoom`.
- Checks recorded (each `pass|fail` with measured values): calibration `innerWidth` ≈ 1280 (±16) at 1.0; `getZoom === 4`; `innerWidth` ≈ 320 (±8) after zoom; `devicePixelRatio` ≈ 4; zoom and width still hold after a full navigation `/products` → `/cart`; screenshot dimensions; browser version; headless mode used; whether `cand-03` hides Place order at zoom 4 (person-reproducible defect).

- [ ] **Step 1:** Write extension + script; run `pnpm spike:zoom`.
- [ ] **Step 2:** If headless fails, retry headed (`headless: false`) and record both results.
- [ ] **Step 3:** Write ADR 0002 with actual measurements, the chosen path, and status: "verified on developer laptop only; deployment-image verification pending (P1-01)" or "failed: <reason>". Either way the Phase 0 demo uses `reflow320` labelled as emulation, and native zoom stays incomplete.
- [ ] **Step 4:** Ask a person to set Chrome zoom to 400% on `http://127.0.0.1:4101/review` with Candidate build 03 and confirm Place order disappears; record the result in the ADR.
- [ ] **Step 5: Commit** `spike: native 400% zoom capability measurement (P0-04)`.

---

### Task 11: Demo freeze — recorded run, docs, status (P0-10)

**Files:**
- Create: `scripts/save-recorded-run.mjs`, `fixtures/recorded-runs/<runId>/…`, `docs/DEMO_SCRIPT.md`, `docs/prompt-disclosure.md`
- Modify: `apps/api/src/main.ts` + `FileRunRepository` (import recorded runs on startup), `README.md`, `docs/BUILD_STATUS.md`
- Test: `apps/api/test/recorded-runs.test.ts`

**Interfaces:**
- `pnpm demo:save-run <runId>` copies `data/runs/<runId>` to `fixtures/recorded-runs/<runId>`, setting `source: 'recorded'` in the copy and dropping `reviews.jsonl`.
- `importRecordedRuns(repo, dir)` on API start copies any recorded run not already in `data/runs`. The UI banner from Task 8 identifies it.

- [ ] **Step 1: Write the failing test:** after `importRecordedRuns`, `repo.get(id)` returns `source: 'recorded'`, artifacts download with matching sha256, and a second import is a no-op (review added in between is kept).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5:** Run the full demo via the UI (cand-02 standard; cand-01 standard; cand-03 standard + reflow320 + zoom400). Save the cand-02 run as a recorded run.
- [ ] **Step 6:** Write `docs/DEMO_SCRIPT.md` (PROTOTYPE §10 script, mapped to Candidate builds 01/02/03, plus the recorded-run fallback and what to say about zoom), README commands section (`pnpm install`, `pnpm e2e:install`, `pnpm dev:prototype`, `pnpm demo:reset`, `pnpm test:prototype`, optional `.env`), and `docs/prompt-disclosure.md` (development prompts used this session; the application prompt files under `prompts/`).
- [ ] **Step 7:** Run the PROTOTYPE §9 smoke checklist; tick only what was observed. Update `docs/BUILD_STATUS.md` with the BACKLOG template: task IDs, real run IDs, `pnpm test:prototype` output summary, zoom spike result, AI status, limitations, next smallest task (P1-01 or remaining P0 gaps).
- [ ] **Step 8: Commit** `docs: demo script, recorded run, build status for Phase 0 (P0-10)`.

---

## Not in this plan (deliberately)

Auth, PostgreSQL/Redis/S3, SSE, keyboard profile, axe, pixel diffs, diff ingestion/code attribution, flow editor/recorder, GitHub App, Firefox, hosted deployment. Second-machine reproduction and the backup video (P0-10) need a teammate and are listed in BUILD_STATUS as human steps.
