---
name: add-lib-helper
description: Add a helper to the shared lib (lib/src) or move a duplicated helper out of one or more userscripts into it — generalizing it, adding TSDoc and tests, exporting it, and replacing the copies. Use when a second script needs a function that lives in another script, when two scripts contain similar helpers, or when a reusable GM API wrapper is being written.
---

# Add or move a shared helper

Hand the multi-file work to the `lib-extractor` agent. Give it the helper, where the copies live,
and which scripts should switch to it. Review its diff against the checklist below.

## When it belongs in lib

- A second script needs it, or two scripts already have similar code.
- It's a generic wrapper around a GM API that any script could reuse.
- It does **not** name a site, selector or storage key. Pass those in as parameters.

## Checklist

1. **Look first.** `ls lib/src` and grep for the behavior. Extend an existing module rather than
   adding a near-duplicate.
2. **Generalize.** Turn hard-coded values (prefixes, keys, boundaries) into parameters or an
   options object. Keep import-time side effects at zero.
3. **Place it.** Put it in an existing module by topic (`dom`, `element`, `storage`, `flag`,
   `env`, `expose`, `guards`, `regex`, `match`, `props`, `cloneable`, `math`, `tally`, `log`), or
   create `lib/src/<topic>.ts`. Scripts import it as `@userscripts/lib/<topic>`; no barrel file
   is needed.
4. **TSDoc.** Include `@category Utilities`, a `@group` (reuse one:
   `grep -rho "@group [A-Za-z ]*" lib/src | sort | uniq -c`), `@param`, `@returns`, a fenced
   `@example`, and `@source`. Name any required GM grant in the description.
5. **Test it** in `lib/src/__tests__/<topic>.test.ts`. If the helper came from a script, move
   that script's tests for it as well.
6. **Replace the copies.** Import the lib version in every script that had one, delete the local
   copy, and run each affected script's tests.
7. **Changelogs.** Add an entry under `[Unreleased]` in `lib/CHANGELOG.md`. If a script's
   behavior changed, add an entry in that script's CHANGELOG too.
8. **Verify.**

```bash
pnpm test:pkg lib
pnpm test                 # every script that bundles it
pnpm type-check && pnpm lint
pnpm release --dry        # shows which scripts' output changed
```
