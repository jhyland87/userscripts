---
paths:
  - '**/__tests__/**'
  - '**/test/**'
  - '**/*.test.ts'
---

<!-- Generated from .cursor/rules/testing/tests.mdc by `pnpm ai:sync`. Edit the source, not this file. -->

# Tests

- Run through the package: `pnpm test:pkg <name>` (or `pnpm test` inside the folder). That builds
  first, which `test/metadata.test.ts` needs, and loads `tools/vitest.setup.ts`, whose fetch guard
  throws on any unmocked `fetch`.
- **No network, ever.** Mock `fetch`, `GM.xmlHttpRequest` and anything else that leaves the process.
- GM APIs: `vite-plugin-monkey/dist/client` is aliased to `lib/testing/gm-stub.ts`. Import
  `gmStore`, `gmMenu`, `resetGm`, `emitRemoteChange` from `@userscripts/lib/testing/gm-stub`, and
  call `resetGm()` (plus `vi.resetModules()` for modules with cached state) in `beforeEach`.
- DOM tests start with `// @vitest-environment happy-dom` unless the package defaults to it.
- Prefer `it.each` / `it.for` tables over loops; see the `writing-tests` skill.
- Tests are exempt from TSDoc and may use `as` / `!`.
