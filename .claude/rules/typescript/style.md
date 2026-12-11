---
paths:
  - '**/*.ts'
  - '**/*.mts'
  - '**/*.js'
  - '**/*.mjs'
---

<!-- Generated from .cursor/rules/typescript/style.mdc by `pnpm ai:sync`. Edit the source, not this file. -->

# TypeScript / JavaScript conventions

`STYLEGUIDE.md`, `eslint.config.js` and `.prettierrc` win wherever this summary differs.

## Doc comments

- `/** … */` JSDoc/TSDoc for public API docs; `//` for implementation notes.
  Stack multi-line implementation comments as `//` lines, not `/* */`.
- **Every exported function, in any file, gets a detailed TSDoc block** — a
  description plus `@param` for each parameter, `@returns`, and an `@example`
  showing representative input/output, ending with `@source`. Match the existing
  file's convention where it already documents this way. (Test files are exempt.)
- **Categorize and group new helpers, utilities, and generic types/interfaces**
  with TypeDoc `@category` and `@group` tags, so generated docs stay navigable
  instead of collapsing into one flat list. Reuse an existing tag value from the
  codebase (`grep -rho "@category [A-Za-z ]*" lib scripts | sort | uniq -c`) before
  coining a new one — a one-off category is worse than a slightly loose fit.
  Applies to shared/exported building blocks, not to module-private helpers.

## TypeScript

Summary of the [Google TS Style Guide](https://google.github.io/styleguide/tsguide.html) —
the parts that come up most. Read the guide only for edge cases this misses.

**Modules**

- Instead of creating large classes/methods/modules from scratch to cover
  a specific role in the application, look to see if there's an acceptable
  NPM package that would suffice. This avoids recreating the wheel.
- Do not use antiquated packages that are mostly not necessary for todays
  javascript websites (eg: jQuery, lodash, underscore, etc).

**Naming**

- `UpperCamelCase`: classes, interfaces, types, enums, type params, components.
- `lowerCamelCase`: variables, params, functions, methods, properties.
- `CONSTANT_CASE`: module-level constants, enum values, static readonly.
- Treat acronyms as words: `loadHttpUrl`, not `loadHTTPURL`.
- Descriptive, not cryptic; length proportional to scope. No `I`-prefix on
  interfaces, no leading/trailing underscores, no `opt_` prefix.

**Types**

- Lean on inference; drop annotations on trivially-inferred values.
- `interface` for object shapes; `type` only for unions/intersections/
  mapped/tuples/primitives.
- Arrays: `T[]` / `readonly T[]`; use `Array<…>` for complex/union elements.
- `Record<K,V>` for known-key dicts; `Map`/`Set` for runtime maps.
- No `any` — use `unknown` and narrow with a type guard. No wrapper types
  (`String`, `Number`, `Boolean`, `Object`); use primitives.
- Don't bake `| null`/`| undefined` into type aliases — add at use sites;
  prefer optional `foo?: T` over `foo: T | undefined`.
- Code also must not use `parseInt` or `parseFloat` to parse numbers, except
  for non-base-10 strings. Both of those functions ignore trailing characters
  in the string, which can shadow error conditions. Use `Number()` followed by
  `Math.floor` or `Math.trunc` (where available) to parse integer numbers.

**Assertions**

- **No `as` type assertions (or `!`) outside test files.** Use type guards,
  runtime checks, generics, `in`-narrowing, or a properly-typed value instead.
  Test files (`*.test.*`, `*.spec.*`, fixtures/mocks) may use `as` freely.
  Prefer refactoring the types over asserting; if a value truly can't be typed
  without an assertion, surface it rather than silently casting.
- Annotate object literals (`const x: Foo = {…}`), don't assert them.

**Null / undefined**

- Prefer `undefined` and optional `?` over `null` (pass `null` through
  unchanged only when a wire protocol uses it).
- `== null` / `!= null` is the one allowed loose check; everything else
  `===` / `!==`.

**Variables & functions**

- `const` by default, `let` only when reassigned, never `var`.
- One declaration per statement.
- Top-level named functions use `function foo() {}`; callbacks/nested helpers
  use arrow functions. Arrow body: concise only when the value is used.
- Rest params over `arguments`. No side-effecting default param values.

**Exports & imports**

- Named exports only — never `export default`, never `export let`.
- ES modules only — no `namespace`, no `import x = require()`, no
  `/// <reference>`.
- `import type` / `export type` for type-only imports. Prefer relative paths
  within a project; avoid deep `../../../` chains.

**Classes**

- TS visibility keywords (`private`/`protected`), not `#private`, unless the
  surrounding code already established `#`. Mark never-reassigned fields
  `readonly`; initialize at declaration. Parameter properties for plain DI.
- Drop empty constructors. No `class { … };` trailing semicolon (class
  _expressions_ do end with `;`).

**Control flow**

- Prefer early returns / guard clauses over deeply nested conditionals
  ("never-nester" mentality). Invert conditions to `return`/`continue`/`break`
  early for edge cases so the happy path stays at the base indentation, instead
  of wrapping the main logic in `if { … } else { … }` pyramids.
- Always brace bodies. `switch` needs a `default`, placed last; non-empty
  cases end in `break`/`return`/`throw`.
- `for…of` over arrays; `Object.keys/entries` over objects — never `for…in`
  on arrays.
- `throw new Error('…')`, never throw a string. Don't leave empty `catch {}`.

**Async**

- Always `async`/`await`; never chain `.then()`/`.catch()`/`.finally()`.
  Wrap fire-and-forget side effects in `void`.

**Formatting (prettier defaults)**

- Semicolons always; single quotes (backticks for templates/multiline);
  trailing commas in multiline literals; ~100-col soft limit.

**Disallowed:** `var`, `with`, `eval`/`new Function`, `debugger`, `const enum`,
modifying built-in prototypes, ASI reliance, self-defined decorators.
