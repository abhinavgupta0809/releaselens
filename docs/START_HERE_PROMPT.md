# Initial Claude handoff

Place the planning documents as described in README.md, then paste the following into Claude Code or a Claude session with repository execution access. If using a chat-only session, attach the documents and request the same phase-specific implementation files; actual execution still needs a development environment.

---

We are building ReleaseLens as a five-person, eight-week Human–AI Interaction project. Our first prototype demonstration is on October 22, 2026. The product compares a user journey on two web-app versions, including accessibility-related conditions, and presents actual evidence plus an AI explanation for a developer to review.

Read CLAUDE.md and docs/PROTOTYPE_OCT22.md first, then docs/BUILD_PLAN.md, docs/BACKLOG.md, docs/EVALUATION_PLAN.md, and docs/SOURCE_NOTES.md. Inspect the current repository before making changes. Follow the updated eight-week scope, with a real working vertical slice in Phase 0.

Implement Phase 0 now, starting with the smallest end-to-end path. Use a controlled checkout demo, a baseline and candidate, real Playwright execution, real screenshots, a report, an explanation with clear provenance, and a review decision that survives refresh. Include the harmless-change control. Use local storage and one job slot behind the planned repository/storage/dispatcher interfaces. Keep PostgreSQL, Redis, auth, recording, and GitHub integration for their later phases.

If model credentials are present, integrate one real grounded analysis call. If not, show a clearly labeled deterministic evidence summary and keep live AI listed as incomplete. Attempt the native 400% zoom capability spike; do not label a 320px reflow test as native browser zoom. Keep actual results distinct from fixtures and recorded demonstrations.

Work through the P0 task IDs and gates, keeping the product runnable at each integration step. Implement setup/reset/smoke commands, run the relevant checks, and fix failures. Preserve existing user work. Record build prompts and design decisions as required by the course.

Maintain docs/BUILD_STATUS.md so another teammate or Claude session can resume immediately. When Phase 0 is demonstrable, provide exact commands, what genuinely works, what is incomplete, test outcomes, and the next buildable phase. Do not claim a feature is complete based only on a mock or an untested implementation.

---

# Resume prompt

Read CLAUDE.md, docs/BUILD_STATUS.md, and the current phase in docs/BACKLOG.md. Inspect the code and actual test state. Continue the next unfinished task while preserving the end-to-end demo. Implement and verify the phase gate, update BUILD_STATUS.md with evidence and remaining limitations, and state the next task. Do not restart the project or replace working adapters without a migration plan.

# Milestone review prompt

Review the current phase against its written acceptance gate and the project's integrity rules. Run the demo path and relevant tests. Check real browser execution, evidence alignment, AI provenance/grounding, profile verification, review persistence, and failure states. Fix actionable defects within this phase. Report actual passed/failed checks and any requirement that is still unimplemented. Do not generate benchmark or pilot results that have not been collected.
