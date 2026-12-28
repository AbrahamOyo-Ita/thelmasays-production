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

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
