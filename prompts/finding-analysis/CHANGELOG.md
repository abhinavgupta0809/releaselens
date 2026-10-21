# finding-analysis prompt versions

Saved model-call records name the version they used, so published versions are never edited in place.

- **v1** (2026-10-20): system prompt and user template verbatim from BUILD_PLAN §10.4.
- **v2** (2026-10-20): v1 plus one system line, "If CODE CONTEXT is none, set suggestedCause to null." The first live demo run (run_mvhcle1c_feab9e) returned a suggestedCause with no diff supplied; the validator rejected it as BUILD_PLAN §10.3 requires, but the prompt had never stated that rule.
