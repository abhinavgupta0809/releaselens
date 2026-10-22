# 0004 — Custom targets: two URLs and a flow instead of only the demo store

Date: 2026-10-21 · Status: accepted (branch `custom-targets`, not merged) · Backlog: early, narrow slice of P2-01 (flow input) without the editor, recorder or auth

## Context

The sign-up proposal says the developer "enters links to the old and new versions of their site and chooses a flow". Phase 0 could only test its own demo store: origins were fixed to `127.0.0.1:4100/4101`, one flow was loaded at startup, and every run called the store's `/__fixture/*` control routes. A teammate asked to test real apps; the first real target chosen is Testsmith's Practice Software Testing site, which has a working and a deliberately buggy version.

## Decisions

1. **Run kinds.** `CreateRunInput` and `Run.request` are a union of `demo` (unchanged) and `custom` (`baselineUrl`, `candidateUrl`, optional `baselineAlsoAllow` / `candidateAlsoAllow`, and the flow JSON). The flow is stored in the run so the report and evidence always match what ran. Manifests without `target` are demo runs, so every existing and recorded run still loads with no migration (schemaVersion stays 1; covered by a contracts test over the three recorded runs).
2. **Which targets are allowed** (`apps/api/src/target-urls.ts`):
   - http/https only; no credentials, path, query or fragment in the URL — origin only.
   - `localhost`, `127.0.0.1` and `[::1]` are always allowed: a developer's own local builds.
   - Any other host must be listed in `RL_ALLOWED_TARGET_HOSTS` (comma-separated hostnames) **and** resolve only to public addresses. Private, loopback, link-local (incl. `169.254.169.254`), CGNAT, multicast, reserved, NAT64 and IPv6 ULA/link-local are refused. Node's `BlockList` applies the IPv4 rules to IPv4-mapped IPv6, so `::ffff:0:0/96` must not be added as a rule (it matches every IPv4 address — caught by a test).
   - Extra "also allow" origins go through the same check.
   - Checks run before a run is created; a refusal is a 400 with the reason, and nothing executes.
3. **Egress per side.** The runner allows the side's origin plus that side's also-allow list, and aborts everything else. Distinct blocked origins are recorded on the attempt (`blockedOrigins`, optional so old manifests stay valid) and shown in the report with a warning that a block can change the result.
4. **No fixture control for custom targets.** No health route, build switch or fixture session: a reachability probe (any HTTP response) replaces the health check (`target_unavailable` when it fails), and each side starts from a fresh browser context with no cookies. The app's own data is not reset; the report says so.
5. **Typed values stay local.** `enterText` values come from `fixtures/data/<fixtureRef>.local.json` (gitignored) or `<fixtureRef>.json`. `fixtureRef` must match `^[a-z0-9][a-z0-9-]{0,63}$`, so it cannot leave the directory. A run is refused if any typed value is missing. Values are never stored in the run, sent from the browser UI, or put in the model prompt (test: a distinctive value never appears in any run file or explanation). Screenshots can still show what was typed into visible fields; use synthetic accounts.
6. **Flow DSL roles** gain `alert` and `status`, because real apps announce confirmations and errors that way. No other DSL change.
7. **UI.** The new-comparison form has a "Demo store / Your app" switch; the demo path is unchanged. "Your app" takes the two URLs, optional extra origins per side, and flow JSON validated live against `FlowSchema`; the submit button stays disabled while the flow is invalid.

## Evidence

Unit/integration (`pnpm test`): 136 passed on Node 23.3 (was 117), including target URL checks, fixture-value loading, custom run job against the demo store with a fixture client that fails on any call, the HTTP custom path, and the value-leak check. `apps/web/test/components.test.tsx` could not start on Node 23.3 or 22.11 (a dependency needs a newer Node); it was not run here. E2E (`pnpm test:e2e`): 6 passed — the three original Phase 0 tests plus three for "Your app" (real comparison, non-allowlisted host refused, invalid flow cannot be submitted).

Real target, flow `fixtures/flows/testsmith-add-to-cart-v1.json`, baseline `https://practicesoftwaretesting.com` (+ `https://api.practicesoftwaretesting.com`), candidate `https://with-bugs.practicesoftwaretesting.com` (+ `https://api-with-bugs.practicesoftwaretesting.com`, `https://cdnjs.cloudflare.com`), profiles standard + reflow320, deterministic explanations (no key):

| Run | Result | What it taught |
|---|---|---|
| run_mvicfr62_222cfb (Combination Pliers) | inconclusive both profiles | Baseline "Add to cart" stayed disabled: the product had gone **out of stock** on the shared live site between probing and running (`in_stock: false` from its API). Correct observation; shared live data changes. |
| run_mvicl2ik_7963cb (Bolt Cutters, cdnjs blocked on candidate) | observed regression at `added` | Same verdict as below, but blocking the candidate's icon stylesheet changed its button's accessible name — the result was checked against an unblocked browser before trusting it. |
| run_mvicwcpp_bdd51d (Bolt Cutters, only analytics blocked) | **observed regression** at `added`, both profiles | Baseline shows "Product added to shopping cart." and cart badge 1; candidate adds the item (badge 1) but never shows the confirmation. Reproduced 2/2 in a plain unblocked browser. |

These runs were made with `RL_DATA_DIR` in a scratch directory; they are not in this repository.

Other observations on the target:
- With the icon stylesheet loaded, the buggy site's button name is `" Add to cart"` (an icon glyph is part of the accessible name), so the flow matches "Add to cart" as a substring.
- The site's `robots.txt` disallows `/checkout`, `/auth`, `/account` and `/admin` for automated agents; the flow stays out of them (no checkout or login).
- Google Analytics, Google Tag Manager and Cloudflare Insights are left blocked; the report lists them.

## Not done / limitations

- No flow recorder or editor, no auth or multi-user, no hosting. Allowlisting is per API process (env), not per user.
- The browser does its own DNS lookup, so the resolved-address check at request time does not stop DNS rebinding of an allowlisted name. Acceptable for local single-user use only; hosted use needs network-level egress controls (BUILD_PLAN security section).
- No reset of the target's data; shared public demo sites change underneath runs (see the out-of-stock run).
- Redirects to origins outside the side's allow list (for example a third-party login) are blocked and show up as blocked origins.
- The web component tests were not run on this machine (Node version).
