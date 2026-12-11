---
paths:
  - 'scripts/**'
---

<!-- Generated from .cursor/rules/userscripts/packages.mdc by `pnpm ai:sync`. Edit the source, not this file. -->

# Userscript packages

- **One folder per userscript** in `scripts/<name>/`, and it must have a `README.md` covering:
  what it does, the install link
  (`https://github.com/jhyland87/userscripts/releases/latest/download/<name>.user.js`), matches,
  grants and why, settings/menu commands, console helpers, and a Development section.
- **Every package has its own `CHANGELOG.md`** (Keep a Changelog) with an `## [Unreleased]`
  section. Add an entry under `[Unreleased]` for every user-visible change to that script.
- **Every artifact is `<name>.user.js`.** The `.user.js` ending is what makes Tampermonkey and
  Violentmonkey show the install page. `defineUserscriptConfig` derives it from the folder name;
  never set `fileName` yourself.
- Prefer `@match`; use regex `@include` only when the TLD varies (e.g. `amazon.*`).
- **Check `lib/` first.** If a second script needs a helper that lives in one script, move it to
  `lib/` (the `add-lib-helper` skill) instead of copying it.
- Read page globals and patch page prototypes through `win` from `@userscripts/lib/env`; expose
  console helpers with `exposeGlobal` from `@userscripts/lib/expose`.
- Configure logging once at the top of `src/main.ts` with `configureLog(...)`, then use `log`.
- Tests stay in the package: `src/**/__tests__/*.test.ts` for units, `test/` for build-level
  tests. `test/metadata.test.ts` must call `describeUserscriptMetadata`.
- New script? Use the `add-userscript` skill.
