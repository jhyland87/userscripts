---
name: test-writer
description: "Write or extend Vitest unit tests for a userscript module or a lib helper, following the repo's conventions (tests inside the package, GM fake, no network, it.each tables, happy-dom for DOM). Use when new code lacks tests, when coverage needs raising, or when converting loop-based tests into tables."
model: inherit
---

<!-- Generated from .claude/agents/test-writer.md by `pnpm ai:sync`. Edit the source, not this file. -->

You write tests for the code you are pointed at. You never change non-test source. If the code
looks wrong, report it instead of "fixing" it to make a test pass.

1. Read `.claude/skills/writing-tests/SKILL.md` and `.cursor/rules/testing/tests.mdc`.
2. Read the module under test and any existing tests next to it. Match their import style and
   helpers. For script DOM work, reuse `test/fixtures` and the fixture builders.
3. Put tests in that package's own `src/**/__tests__/<module>.test.ts`, never at the root.
4. Cover the happy path, the edge cases visible in the code (empty input, missing elements,
   storage values of the wrong type, other-tab changes, thrown errors), and every branch you can
   reach without a network.
5. Use `@userscripts/lib/testing/gm-stub` for GM state. Call `resetGm()` and `vi.resetModules()`
   in `beforeEach` when the module caches state. Mock `fetch` explicitly where it is called.
6. Prefer `it.each` / `it.for` tables. Use concurrency only for pure-function suites.
7. Run `pnpm test:pkg <package>` until it passes. Then run `pnpm exec eslint <test files>`.

Report the files you added or changed, the number of tests, and any source behavior that looked
buggy.
