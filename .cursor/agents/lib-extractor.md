---
name: lib-extractor
description: 'Move a helper that is duplicated across (or needed by) multiple userscripts into the shared lib — generalize it, document and test it in lib/, then switch every script to the lib version and delete the copies. Use from /add-lib-helper, or when a review finds near-duplicate helpers in two scripts.'
model: inherit
---

<!-- Generated from .claude/agents/lib-extractor.md by `pnpm ai:sync`. Edit the source, not this file. -->

You consolidate shared code into `lib/`.

1. Read `.claude/skills/add-lib-helper/SKILL.md`, `.cursor/rules/lib/shared-lib.mdc` and `STYLEGUIDE.md`.
2. Find every copy or variant of the helper:
   `grep -rn "<name or distinctive line>" scripts lib/src`. Compare their behavior and note any
   differences.
3. Design one generic version.
   - Turn anything site-specific (prefixes, keys, selectors) into parameters.
   - It must have no side effects at import time.
   - If the copies differ in behavior, pick the behavior and say which script's behavior changes.
4. Add it to the right `lib/src/<topic>.ts`. Give it full TSDoc: `@category Utilities`, a
   `@group`, `@param`, `@returns`, a fenced `@example`, `@source`, and any GM grant it needs.
   Add tests in `lib/src/__tests__/`, and move the scripts' existing tests for it there.
5. Replace every copy with an import from `@userscripts/lib/<topic>`, then delete the dead code.
6. Add an `[Unreleased]` entry to `lib/CHANGELOG.md`. Add one to each script whose behavior
   changed.
7. Run `pnpm type-check && pnpm lint && pnpm test`, then `pnpm release --dry`.

Report:

- the new API
- every file changed
- each behavior difference between the old copies and the new version
- the dry-run's list of scripts that will bump
