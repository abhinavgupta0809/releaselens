# feat/keyboard status notes (2026-11-24)

Task: P1-02 keyboard semantic executor and focus sequence, plus a target-size measurement (stretch). Decision record: `docs/decisions/0007-keyboard-profile.md`.

## What runs

- The `keyboard` profile goes end to end through the runner and the API run job. Baseline completes. cand-04 is `observed_regression` at `submit` (`not_keyboard_reachable`) in keyboard and `no_detected_regression` in standard. I checked the API path once with a temporary test that I deleted afterwards.
- Every step records the focus sequence (role and name of each Tab stop), the activation key and the observed effect.
- `targetSize` is recorded on every acted-on target in every profile, with the SC 2.5.8 spacing exception evaluated.

## Commands and results

- `pnpm typecheck`: clean (`tsc -p tsconfig.json --noEmit`, no output).
- `pnpm test`: `Test Files 21 passed (21)`, `Tests 160 passed (160)`. Before this branch: 19 files, 147 tests.
- I didn't run `test:e2e`, `test:prototype`, `dev:prototype` or `spike:zoom`, because they use shared fixed ports.

## Contract changes (additive, schemaVersion stays 1)

- `enums.ts`: `ProfileId` adds `keyboard`. `BuildId` adds `cand-04`. `FailureReason` adds `not_keyboard_reachable`, `not_keyboard_activatable` and `unsupported_action`.
- `run.ts`: new `FocusStopSchema`, `KeyboardEvidenceSchema` and `TargetSizeSchema`. `StepObservation.keyboard?` and `StepObservation.targetSize?` are optional. `RequestedProfilesSchema` max goes from 3 to 4.

## Edits outside my area (one line each)

- `apps/api/src/run-job.ts`: the profile cast is now `Exclude<ProfileId, 'zoom400'>` instead of `'standard' | 'reflow320'`.
- `apps/api/test/api.test.ts`: the options test now lists `cand-04`.
- `apps/web/src/labels.ts`: **not edited.** No per-profile label map exists there. The web reads `pair.label` and the API options read `PROFILES[id].label` from the runner, so the keyboard label shows up without a web change. `RunReport.tsx` shows "Executed as labelled" for `verified`.

## Merge notes

- When `packages/analysis/src/compare.ts` sees `unsupported_action`, its outcome is `inconclusive` with note `flow_compatibility` ("a flow target was missing or ambiguous"). That wording fits poorly. The analysis owner may want a dedicated note.
- The new-comparison form lists profiles from `/api/v1/options`. Keyboard appears second, and cand-04 appears as "Candidate build 04".
- Anyone else who adds a `BuildId` or `FailureReason` value will conflict in `enums.ts`. It's a trivial union merge.

## Next smallest task

Add a seeded R09 candidate to the demo store: a focusable control that ignores Enter. Today the classification is tested only on a probe page in `packages/runner/test/keyboard.test.ts`.
