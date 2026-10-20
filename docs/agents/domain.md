# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root.
- **`docs/decisions/`**: read decision records that touch the area you're about to work in.

**This repo keeps decision records in `docs/decisions/`, not `docs/adr/`.** `CLAUDE.md` and `docs/BUILD_PLAN.md` §5.3 already put scope changes and design decisions there. Wherever a skill says `docs/adr/`, read and write `docs/decisions/` instead, using the same `NNNN-slug.md` numbering.

If any of these files don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates them lazily when terms or decisions actually get resolved.

## Project docs outrank skill output

`docs/PROTOTYPE_OCT22.md` (Phase 0 scope), `docs/BUILD_PLAN.md`, `docs/EVALUATION_PLAN.md` and the integrity rules in `CLAUDE.md` are the binding specification. A glossary entry or decision record must not quietly contradict them. If one does, say so explicitly and propose updating the plan or recording a scope change in `docs/decisions/`.

## File structure

Single-context repo:

```
/
├── GLOSSARY.md
├── docs/decisions/
│   ├── 0001-phase0-stack.md
│   └── 0002-native-zoom-spike.md
├── apps/
└── packages/
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag decision-record conflicts

If your output contradicts an existing decision record, surface it explicitly rather than silently overriding:

> _Contradicts 0002 (native zoom spike), but worth reopening because…_
