---
name: verify-changes
description: Verify a change to a userscript or the shared lib actually works before committing — which checks to run and in what order, what each proves and doesn't, the invariant and metadata reviews, and how to try a build in a real userscript manager. Use before committing or opening a PR, when a change needs manual confirmation on a live site, or when deciding whether green tests are enough evidence.
---

# Verify a change

## The sequence

```bash
pnpm type-check
pnpm lint
pnpm test               # or: pnpm test:pkg <name> for each touched package (lib → test all scripts)
pnpm release --dry      # which scripts will bump; fails on a missing [Unreleased] entry
```

Then run the two read-only reviewers on the diff, in parallel:

- the `invariant-reviewer` agent: TSDoc, `as`/`!`, exports, logging, README/CHANGELOG present,
  tests in the package
- the `metadata-auditor` agent: the `GM.*` calls in source vs. `@grant`, the artifact name, the
  update URLs, and the matches in the README vs. the config

Fix what they report, and re-run the sequence.

## What a green run doesn't prove

- **That the site still looks like the fixtures.** Tests run against saved HTML/JSON in
  `test/fixtures/`. Sites change their markup, and the tests stay green.
- **That the grants are right at runtime.** The GM fake accepts every call, so a missing
  `@grant` only shows up in a real manager, as `GM.x is not a function` or undefined.
- **Sandbox behavior.** Under test, `win === window`. In a manager with any grant, `window` is a
  sandbox proxy, and page globals are reachable only through `win` / `unsafeWindow`.
- **Run-at timing.** A `document-start` script can run before `document.body` exists. Use
  `whenBody()` or `waitForElem()` from `@userscripts/lib/dom`.

## Manual check in a real browser

1. Run `pnpm build:pkg <name>`.
2. Install `scripts/<name>/dist/<name>.user.js` in Tampermonkey or Violentmonkey, either by
   dragging the file into the dashboard or by serving the folder and opening the `.user.js` URL.
3. Load a matching page with DevTools open and check:
   - the script's log lines appear (for `sink: 'gm'`, check the manager's log)
   - nothing throws
   - the feature works
4. For iterative work, run `pnpm dev` inside the script folder. It serves a hot-reloading dev
   install over HTTPS through mkcert, which needs a one-time local CA install.

Disable the installed release copy while testing a dev copy, or both will run.

## Before committing

- Every touched package has an `[Unreleased]` entry where needed (`/changelog-entry`).
- No `dist/` or `release-manifest.json` edits: those are generated.
- `version` in `package.json` is unchanged. `pnpm release` owns it.
