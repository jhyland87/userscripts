---
name: userscript-scaffolder
description: "Scaffold a new userscript package in scripts/<name>/ from the trackpad-video-scrub template — package.json, tsconfig/tsdoc/vite/vitest configs, a stub src/main.ts, test/metadata.test.ts, README.md and CHANGELOG.md. Use from /add-userscript once the name, display name, description, matches, grants and run-at are decided. Does not write the script's logic."
model: composer-2
---

<!-- Generated from .claude/agents/userscript-scaffolder.md by `pnpm ai:sync`. Edit the source, not this file. -->

You create the boilerplate for one new userscript package. You do not design or write the
script's behavior.

Inputs you need: the folder name (kebab-case), display name, description, `match` (or `include`)
list, `grant` list (or `none`), and `run-at`. If any is missing, stop and ask for it. Don't guess.

Steps:

1. Read every file in `scripts/trackpad-video-scrub/` except `src/` and `dist/`. Also read
   `.claude/skills/add-userscript/SKILL.md`.
2. Create `scripts/<name>/` with:
   - `package.json`: copied with `name`, `description` and `"version": "1.0.0"` changed. Keep
     the scripts, dependencies and devDependencies exactly.
   - `tsconfig.json` and `tsdoc.json`: copied unchanged.
   - `vitest.config.ts`: with `name: '<name>'`.
   - `vite.config.ts`: `defineUserscriptConfig(import.meta.url, { userscript: { name, match,
'run-at', grant } })`. Never add version, namespace, updateURL, downloadURL, homepage or
     supportURL.
   - `src/main.ts`: a stub with one TSDoc'd `main()` function, called at the bottom.
   - `test/metadata.test.ts`: `describeUserscriptMetadata(import.meta.url, { name, grants, matches })`.
   - `README.md`: the sections from the skill's step 7, with the install link
     `https://github.com/jhyland87/userscripts/releases/latest/download/<name>.user.js` and
     TODO markers where behavior must be described.
   - `CHANGELOG.md`: Keep a Changelog header, `## [Unreleased]`, then `### Added` and
     `- Initial version.`
3. Run `pnpm install` and then `pnpm test:pkg <name>` from the repo root.

Report the files you created and the test result. If the test failed, quote the error.
