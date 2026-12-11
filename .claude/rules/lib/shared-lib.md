---
paths:
  - 'lib/**'
---

<!-- Generated from .cursor/rules/lib/shared-lib.mdc by `pnpm ai:sync`. Edit the source, not this file. -->

# Shared lib (`@userscripts/lib`)

- Only generic code: nothing that names a specific site, selector or storage key. Site-specific
  logic stays in its script.
- **No side effects at import time.** Importing a module must not touch the DOM, storage or
  globals; tree-shaking relies on it and so do scripts with `@grant none`.
- A helper belongs here once **two scripts** need it, or when it wraps a GM API in a way any
  script would reuse.
- Every exported function has full TSDoc (`@category Utilities`, a `@group`, `@param`,
  `@returns`, fenced `@example`, `@source`) and a test in `lib/src/__tests__/`.
- Document the grants a helper needs in its TSDoc (e.g. `el` needs `GM.addElement`).
- Changing a helper's output changes every script that bundles it: `pnpm release --dry` shows
  which ones will bump. Keep behavior changes deliberate and note them in `lib/CHANGELOG.md`.
- Import other lib modules relatively (`./guards`); scripts import `@userscripts/lib/<module>`.
