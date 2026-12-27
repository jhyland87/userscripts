<!-- Generated from .cursor/rules/project/core.mdc by `pnpm ai:sync`. Edit the source, not this file. -->

# Core workflow

Read `AGENTS.md` for the layout, commands and invariants; `STYLEGUIDE.md` for TypeScript style.

- **Verify in this order** before calling work done: `pnpm type-check` → `pnpm lint` →
  `pnpm test` (or `pnpm test:pkg <name>`) → `pnpm release --dry`. See the `verify-changes` skill.
- **Run `pnpm format`** after editing (Claude Code formats automatically through a hook; Cursor
  does not).
- **Never edit generated files**: `dist/`, `release-manifest.json`, `pnpm-lock.yaml`,
  `.claude/rules/**` (generated from `.cursor/rules/**`) and `.cursor/agents/**` (generated from
  `.claude/agents/**`). After changing a rule or subagent source, run `pnpm ai:sync`.
- **Check `lib/` before writing a helper**, and prefer GM APIs over hand-rolled logic.
- **Don't build what a good public module already does.** If a well-maintained npm package
  supports a piece of functionality (e.g. `p-queue` for concurrency limits, `picomatch` for
  globs), depend on it instead of writing it from scratch in the repo.
- Every package change that a user would notice gets an `[Unreleased]` entry in that package's
  `CHANGELOG.md` (the `changelog-entry` skill).
