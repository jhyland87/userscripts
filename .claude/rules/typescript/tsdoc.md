---
paths:
  - 'lib/src/**/*.ts'
  - 'scripts/*/src/**/*.ts'
  - 'tools/*.ts'
---

<!-- Generated from .cursor/rules/typescript/tsdoc.mdc by `pnpm ai:sync`. Edit the source, not this file. -->

# TSDoc

- **Every function gets a `/** … */` block**, including private helpers. Tests, fixtures and
  mocks are exempt. `tsdoc/syntax` is an ESLint error.
- Tag order: summary → detail → `@remarks` → `@category` → `@group` → `@typeParam` → `@param` →
  `@returns` → `@throws` → `@see` → `@example` → `@source`. **No blank lines between tags.**
- `@param name - description` (the hyphen is required).
- **Fence every `@example`** with ` ```typescript ` and show input → output. Unfenced
  examples fail lint as soon as they contain `{`, `}` or `>`.
- Exported lib helpers also get `@category Utilities` and a `@group` (reuse an existing one).
- Only tags declared in the root `tsdoc.json` are allowed; each package needs a `tsdoc.json` that
  extends it.

Details and error fixes: the `typedoc-comments` skill.
