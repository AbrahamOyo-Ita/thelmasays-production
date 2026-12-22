# Agent instructions (Codex and any other coding agent)

Before you write any code in this repository, read these, in this order:

1. `CLAUDE.md`: the engineering rules. Every rule there applies to you. The non-negotiables are not optional.
2. `docs/BUILD-PATTERNS.md`: how this codebase is built, layer by layer, with the reference files to copy.
3. `docs/DECISIONS.md`: decisions that override the PRD. D-002 and D-032 set the visual language.
4. The handoff brief you were given in `docs/handoff/`, then the PRD sections it names.

Build from task files in `docs/tasks/<REQ-ID>.md`. If one does not exist for the requirement you are building, write it first
(same format as the existing ones: inputs, outputs, states, edge cases, tests that prove it), then build.

When the PRD and reality disagree, do the sensible thing and record it as a new row in `docs/DECISIONS.md`.
When you are blocked on the owner, add it to `docs/OPEN-QUESTIONS.md` and keep building around it.
