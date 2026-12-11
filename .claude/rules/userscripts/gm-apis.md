---
paths:
  - 'scripts/*/src/**/*.ts'
  - 'scripts/*/vite.config.ts'
  - 'scripts/*/test/metadata.test.ts'
  - 'lib/src/**/*.ts'
---

<!-- Generated from .cursor/rules/userscripts/gm-apis.mdc by `pnpm ai:sync`. Edit the source, not this file. -->

# GM APIs

- **Use a GM API whenever one fits** before writing the logic yourself or adding a library:
  `GM.addStyle`, `GM.addElement`, `GM.getValue` / `setValue` / `deleteValue` / `listValues`,
  `GM.addValueChangeListener`, `GM.xmlHttpRequest` (cross-origin requests), `GM.registerMenuCommand`,
  `GM.notification`, `GM.setClipboard`, `GM.openInTab`, `GM.download`, `GM.info`.
- Import them from `vite-plugin-monkey/dist/client` (tests alias it to the GM fake).
- **List every grant explicitly** in the script's `vite.config.ts` — `autoGrant` is off because
  it misses `GM.x` member access — and keep `test/metadata.test.ts`'s `grants` identical. Count
  grants needed by the lib modules the script imports (`element` → `GM.addElement`, `storage` /
  `flag` → the `GM.*Value*` calls used, `env` / `expose` → `unsafeWindow`, `log` with
  `sink: 'gm'` → `GM_log`).
- Use `grant: 'none'` only when the script needs no GM API at all.
- The `metadata-auditor` subagent checks usage against grants.
