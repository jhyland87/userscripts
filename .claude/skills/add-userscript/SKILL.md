---
name: add-userscript
description: Create a new userscript package in scripts/<name>/ — folder, package.json, vite.config.ts with the metadata block, tsconfig/tsdoc/vitest configs, src/main.ts, metadata test, README and CHANGELOG — or port an existing loose .user.js / .userscript.js file into one. Use whenever a new userscript is being added to the repo, an existing script is being brought in from elsewhere, or someone asks how a script package is laid out.
---

# Add a userscript

Work the checklist in order. Skipping a step usually breaks the release (no CHANGELOG, wrong
artifact name) or the install (missing grant), not the build, so it goes unnoticed.

Delegate the mechanical scaffolding (steps 1–4 and 7–8) to the `userscript-scaffolder` agent with
the name, display name, description, matches, grants and run-at. Write the actual logic (step 5)
yourself.

## 1. Pick the name

The folder name is the package name **and** the artifact name: `scripts/<name>/` builds
`<name>.user.js`. Use kebab-case and keep it stable, because renaming it breaks every installed
copy's update URL.

## 2. Copy the package shape from `scripts/trackpad-video-scrub/`

| File                          | Change                                                                                                                                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `package.json`                | `name`, `description` (becomes `@description`), `version` (`1.0.0` for new, or the old script's version when porting). Keep the `scripts`, the `@userscripts/lib` dependency and the `@userscripts/tools` devDependency. |
| `tsconfig.json`, `tsdoc.json` | Copy unchanged.                                                                                                                                                                                                          |
| `vitest.config.ts`            | Set `name`. Pass `environment: 'happy-dom'` if most tests touch the DOM.                                                                                                                                                 |

## 3. `vite.config.ts`

```ts
import { defineUserscriptConfig } from '@userscripts/tools/define-userscript';

export default defineUserscriptConfig(import.meta.url, {
  userscript: {
    name: 'Display Name',
    match: ['https://example.com/*'],
    'run-at': 'document-idle',
    grant: ['GM.addStyle', 'GM.getValue', 'GM.setValue'], // or 'none'
  },
});
```

- Never set `version`, `namespace`, `updateURL`, `downloadURL`, `homepage` or `supportURL`. The
  factory derives them.
- List **every** GM API the code calls. `autoGrant` is off.
- Use `@include` regexes only when `@match` can't express the URLs (a varying TLD, for example).

## 4. `src/main.ts`

The entry point. If the script logs, call `configureLog({ scopes: ['Display Name'] })` first
(`sink: 'gm'` to keep output away from the page's console). Keep `main.ts` thin and put logic in
modules next to it.

## 5. Write the logic

- Check `lib/src/` before writing any helper: DOM waiting (`dom`), element building (`element`),
  storage (`storage`, `flag`), page window (`env`, `expose`), guards, regex, math.
- Prefer GM APIs over hand-written code (see `.cursor/rules/userscripts/gm-apis.mdc`).
- Follow `STYLEGUIDE.md`. Every function needs TSDoc.

## 6. Tests

- Unit tests go in `src/__tests__/*.test.ts`. Use the `test-writer` agent, or follow `/writing-tests`.
- `test/metadata.test.ts`:

```ts
import { describeUserscriptMetadata } from '@userscripts/tools/metadata-test';

describeUserscriptMetadata(import.meta.url, { name: 'Display Name', grants: [...], matches: [...] });
```

## 7. README.md

Include, in this order:

- what the script does
- **Install** link: `https://github.com/jhyland87/userscripts/releases/latest/download/<name>.user.js`
- usage
- a metadata table (matches, grants and why each one, run-at)
- settings and menu commands
- console helpers
- a Development section

Also add a row for the script to the table in the root `README.md` (install link, version, one
line on what it does). `pnpm release` keeps the version current, and a `tools` test fails when a
script has no row.

## 8. CHANGELOG.md

Use Keep a Changelog with an empty `## [Unreleased]`. A brand-new script gets its first entry
under `[Unreleased]`; `pnpm release` turns that into its first version. A ported script keeps
its history.

## 9. Verify

```bash
pnpm install
pnpm test:pkg <name>
pnpm --filter <name> type-check
pnpm exec eslint scripts/<name>
pnpm release --dry      # the new script shows up as "first release"
```

Install `scripts/<name>/dist/<name>.user.js` in Tampermonkey or Violentmonkey and try it on a
matching page. When porting, delete the old loose file only after this works.
