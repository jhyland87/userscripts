---
paths:
  - 'scripts/*/package.json'
  - 'scripts/*/CHANGELOG.md'
  - 'scripts/*/vite.config.ts'
  - lib/CHANGELOG.md
  - tools/CHANGELOG.md
  - release-manifest.json
  - 'tools/release*.ts'
---

<!-- Generated from .cursor/rules/userscripts/versioning.mdc by `pnpm ai:sync`. Edit the source, not this file. -->

# Versions and releases

- **Never hand-edit `version`** in a script's `package.json`, and never set `@version`,
  `@namespace`, `@updateURL`, `@downloadURL`, `@homepage` or `@supportURL` in `vite.config.ts`.
  (A script moved in from another repo passes `legacyNamespace` so existing installs update in
  place.)
- `pnpm release` bumps a script **only when its built output** (minus the `@version` line)
  differs from `release-manifest.json`, so unchanged scripts never auto-update. Every release
  still uploads every script, so each `releases/latest/download/<name>.user.js` keeps working.
- Never write a version heading in a CHANGELOG — `pnpm release` moves `[Unreleased]` under it.
  A script whose own files changed needs an `[Unreleased]` entry or the release and CI fail;
  scripts that only re-bundle a changed `lib/` get an automatic entry.
- Releasing is manual: the `cut-release` skill.
