# Userscripts monorepo

TypeScript userscripts for Tampermonkey, Violentmonkey and Greasemonkey. Each script is its own
pnpm workspace package under `scripts/<name>/`, built by Vite + vite-plugin-monkey into
`<name>.user.js`. Helpers shared by more than one script live in `lib/` and are bundled into each
script at build time (tree-shaken). Every GitHub release carries every script, so
`https://github.com/jhyland87/userscripts/releases/latest/download/<name>.user.js` always
installs and auto-updates.

Style: [STYLEGUIDE.md](STYLEGUIDE.md). Rules for specific areas: `.cursor/rules/` (see [AI config](#ai-config)).

## Commands

| Command                             | What it does                                                                      |
| ----------------------------------- | --------------------------------------------------------------------------------- |
| `pnpm install`                      | Install everything (pnpm 11, Node ≥ 22.18)                                        |
| `pnpm build`                        | Build every script, then collect `scripts/*/dist/*.user.js` into `dist/`          |
| `pnpm build:pkg <name>`             | Build one package                                                                 |
| `pnpm test`                         | Build and test every package                                                      |
| `pnpm test:pkg <name>`              | Build and test one package (`lib`, `tools`, or a script folder name)              |
| `pnpm --filter <name> <script>`     | Any package script, e.g. `pnpm --filter news-liberator test:watch`                |
| `pnpm type-check`                   | `tsc` in every package                                                            |
| `pnpm lint`                         | ESLint over the repo (TSDoc syntax, no `as`/`!`, naming, no console) + `ai:check` |
| `pnpm ai:sync` / `ai:check`         | Regenerate / check the Cursor ⇄ Claude copies of rules and subagents              |
| `pnpm format` / `format:check`      | Prettier                                                                          |
| `pnpm release --dry`                | Show which scripts the next release would bump                                    |
| `pnpm release`                      | Bump changed scripts, update `release-manifest.json` and changelogs, commit, tag  |
| `pnpm dev` (inside a script folder) | Hot-reloading dev install over HTTPS (mkcert)                                     |

Inside any package folder, `pnpm test` / `pnpm build` run just that package.

## Layout

```
lib/              @userscripts/lib — shared helpers (src/*.ts), tests in src/__tests__/,
                  GM fake for tests in testing/gm-stub.ts
tools/            @userscripts/tools — define-userscript.ts (Vite config factory), vitest.shared.ts,
                  metadata-test.ts, release/verify/notes scripts
scripts/<name>/   one userscript: package.json, vite.config.ts, vitest.config.ts, README.md,
                  CHANGELOG.md, src/ (main.ts entry, src/__tests__/), test/metadata.test.ts
release-manifest.json   last released version + content hash of every script
```

## Invariants

1. **One folder per userscript** under `scripts/`, with its own `README.md` and `CHANGELOG.md`.
2. **Every artifact is `<folder>.user.js`.** `defineUserscriptConfig` sets the file name and the
   update/download URLs; never set `version`, `namespace`, `updateURL`, `downloadURL`,
   `homepage` or `supportURL` in a script's `vite.config.ts` (a script moved in from another repo may pass `legacyNamespace`).
3. **Never hand-edit `version`.** `pnpm release` bumps a script only when its built output
   (minus the `@version` line) differs from `release-manifest.json`, so unchanged scripts never
   auto-update. `pnpm release --bump <name>=minor|major` picks a bigger bump.
4. **Every package keeps a Keep a Changelog `CHANGELOG.md`** with an `## [Unreleased]` section.
   Any change to a script's own files needs an `[Unreleased]` entry (CI fails otherwise).
   Scripts that only changed because `lib/` changed get an automatic "shared library" entry.
5. **Tests live in their package**: `src/**/__tests__/*.test.ts` and `test/*.test.ts`.
6. **Prefer GM APIs** over hand-written logic or libraries, and list every grant explicitly.
7. **Check `lib/` before writing a helper.** Move a helper into `lib/` as soon as a second script
   needs it (`/add-lib-helper`).
8. **TSDoc on every function** (tests exempt); `@example` blocks are fenced with ` ```typescript `.
9. **No `as` / `!` outside tests**, no `export default` outside Vite/Vitest configs, no `console`
   outside `lib/src/log.ts` and `tools/`.

## Verifying a change

```bash
pnpm type-check && pnpm lint && pnpm test   # or the :pkg variants for one package
pnpm release --dry                          # which scripts will bump, and missing changelog entries
```

Then install `scripts/<name>/dist/<name>.user.js` in a userscript manager and try it on a real
page; see `/verify-changes`. Tests don't prove the page's DOM still looks like the fixtures.

## Releasing

`pnpm release` locally, review the commit, `git push --follow-tags`. The `release-*` tag runs
`.github/workflows/release.yml`, which rebuilds, checks every artifact against the manifest, and
publishes all `*.user.js` files plus `manifest.json`. See `/cut-release`.

## Skills and agents

| Skill (slash command)                                         | Agent it hands off to                    | Model  |
| ------------------------------------------------------------- | ---------------------------------------- | ------ |
| `/add-userscript` — scaffold a new script package             | `userscript-scaffolder`                  | haiku  |
| `/add-lib-helper` — move or add a shared helper               | `lib-extractor`                          | sonnet |
| `/writing-tests` — Vitest conventions                         | `test-writer`                            | sonnet |
| `/typedoc-comments` — TSDoc rules                             | —                                        | —      |
| `/changelog-entry` — add `[Unreleased]` entries from the diff | `changelog-writer`                       | haiku  |
| `/verify-changes` — checks before committing                  | `invariant-reviewer`, `metadata-auditor` | haiku  |
| `/cut-release` — release flow (manual only)                   | `release-checker`                        | haiku  |

## AI config

One hand-edited source per kind of file; `pnpm ai:sync` writes the other tool's copy and
`pnpm ai:check` (part of `pnpm lint` and CI) fails when a copy is stale.

| Kind      | Source (edit this)               | Generated copy (never edit)     | Read by                                |
| --------- | -------------------------------- | ------------------------------- | -------------------------------------- |
| Rules     | `.cursor/rules/<area>/*.mdc`     | `.claude/rules/<area>/*.md`     | Cursor / Claude Code                   |
| Skills    | `.claude/skills/<name>/SKILL.md` | — (both tools read this folder) | Cursor and Claude Code                 |
| Subagents | `.claude/agents/*.md`            | `.cursor/agents/*.md`           | Claude Code / Cursor (`.cursor/` wins) |
| Project   | `AGENTS.md`                      | `CLAUDE.md` imports it          | Cursor, Claude Code, other agents      |

- Rules are either **Always Apply** (`alwaysApply: true`) or **Apply to Specific Files**
  (`globs`); those two map onto Claude Code rules. On-demand guidance goes in a skill instead —
  the sync rejects description-only and manual rules.
- Commands are skills (invoked as `/<name>`); there is no separate commands folder.
- Subagent models map through `CURSOR_MODEL_FOR` in `tools/ai-config.ts` (haiku → `composer-2`,
  sonnet → `inherit`); agents without Write/Edit tools become `readonly: true` in Cursor.

Hooks (`.claude/settings.json`): Prettier runs after every edit to a `.ts` file; editing a rule
or subagent source re-runs `pnpm ai:sync`; edits to the generated copies, `dist/`
and `release-manifest.json` are blocked.
