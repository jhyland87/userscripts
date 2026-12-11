# TypeScript style guide

The house style for this userscripts monorepo. It follows the Google TypeScript style guide, with a handful
of deliberate deviations recorded in the first section — read those before applying
anything you remember from elsewhere — the assertions rule in particular is stricter here
than most codebases.

Precedence: the linter and Prettier config win over this document; this document wins over
personal habit. Match the surrounding file when a local area already settled on something
and reformatting it isn't the point of your change.

---

## Where this repo deviates

| Topic                 | Google                                                     | This repo                                                                                            |
| --------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `as` / `!` assertions | Allowed with a justifying comment                          | **Banned outside test files.** Use a type guard, generic, or `in`-narrowing                          |
| Doc comments          | JSDoc for API docs only; avoid restating types             | **Every function**, including private helpers, gets a TSDoc block                                    |
| `null` vs `undefined` | No preference                                              | **Prefer `undefined`.** Pass `null` through unchanged only where a wire protocol uses it             |
| `_` prefix            | Never an identifier prefix or suffix                       | **`_`-prefixed params/vars mark intentional non-use** (`argsIgnorePattern: "^_"`)                    |
| Class field order     | Not addressed                                              | **All properties declared at the top**, above the methods                                            |
| `readonly`            | Mark class fields never reassigned outside the constructor | **`readonly` by default**, on interface and type members too; mutability is the deliberate exception |

Everything else below follows Google.

### Formatting is Prettier's job

`.prettierrc`: `printWidth: 100`, `trailingComma: "all"`, `singleQuote: true`. Semicolons always. Don't hand-tune whitespace — run the formatter.

---

## Modules

- **Named exports.** A default export has no canonical name, so two files can import the
  same thing under different names and nothing errors.
  - **Never `export default`** — except `vite.config.ts` / `vitest.config.ts`, which Vite requires.
- **Never `export let`.** Mutable exports behave differently across re-export boundaries.
  Export a getter function instead.
- **ES modules only.** No `namespace Foo {}`, no `import x = require(...)`, no
  `/// <reference>`. `namespace` is permitted only to describe third-party ambient code.
- **`import type` / `export type`** when a symbol is used only as a type.
- **Only export what's used outside the module.** Minimize the exported surface.
- **No container classes for namespacing** — a class of `static` members used purely to
  group things. Export the constants and functions individually.
- Prefer relative paths within the project; avoid deep `../../../` chains.
- Prefer named imports for a few well-known symbols, namespace imports (`import * as x`)
  when pulling many symbols from a large API.
- Reuse before you write: prefer a maintained npm package over a hand-rolled utility, but
  don't add antiquated ones (jQuery, lodash-style kitchen sinks, underscore) for things
  modern JS does natively.

## Naming

| Case             | Applies to                                                            |
| ---------------- | --------------------------------------------------------------------- |
| `UpperCamelCase` | classes, interfaces, types, enums, decorators, type parameters        |
| `lowerCamelCase` | variables, parameters, functions, methods, properties, module aliases |
| `CONSTANT_CASE`  | module-level constants, enum values, `static readonly` fields         |

- **Treat acronyms as words**: `loadHttpUrl`, not `loadHTTPURL`; `customerId`, not
  `customerID`. Exception for platform names that are spelled that way (`XMLHttpRequest`).
- **Descriptive, not cryptic.** No ambiguous abbreviations, no deleting letters inside a
  word (`cstmrId`), no Hungarian notation. Length should track scope — a variable alive for
  five lines can be short; an exported name cannot.
- **No `I` prefix on interfaces**, no type-suffixed names where the type already says it.
- **No leading or trailing underscores on class members.**
- **`_`-prefixed names are the exception**, and only to mark something deliberately unused:
  an ignored parameter, a caught-and-discarded error. ESLint's `no-unused-vars` is
  configured to accept exactly that.
- `CONSTANT_CASE` only for values instantiated once for the program's lifetime. A `const`
  inside a function is `lowerCamelCase` even though it never changes.

## Types

- **Lean on inference.** Drop annotations that restate a literal: `const x = true`, not
  `const x: boolean = true`. Annotate when inference would produce `unknown` (`new
Set<string>()`), or when a complex expression's type isn't obvious at a glance.
- **`interface` for object shapes**, especially any shape that might later be extended —
  an interface can be `extends`-ed and declaration-merged, a type alias can't, and errors
  surface at the declaration rather than at every use site. Reach for `type` when the thing
  isn't an extensible object shape: primitives, unions, complex intersections, mapped and
  conditional types, tuples, and function signatures.

  ```ts
  // yes — extensible object shape
  interface SupplierOptions {
    readonly baseUrl: string;
    readonly limit?: number;
  }

  // yes — union, not an object shape
  type ShippingRange = 'domestic' | 'worldwide' | 'regional';

  // no — object shape as a type alias
  type SupplierOptions = { baseUrl: string };
  ```

- **Properties are `readonly` unless they are meant to be mutated.** Make immutability the
  default and reassignability the deliberate exception — a mutable field should be a choice
  a reader can see, not the fallback. Applies to interface and type-alias members as much
  as to class fields.

  ```ts
  interface CachedQuery {
    readonly query: string;
    readonly results: readonly Product[];
    hitCount: number; // deliberately mutable — incremented on every cache read
  }
  ```

- **Annotate object literals, don't assert them**: `const foo: Foo = {…}`. An assertion
  hides the field-rename bugs that an annotation catches.
- **Arrays**: `T[]` / `readonly T[]` for simple element types; `Array<T>` when the element
  type is a union or an inline object. Applies at each nesting level.
- **`Record<K, V>`** for dictionaries with statically known keys; **`Map`/`Set`** for
  genuine runtime maps. Index signatures need a meaningful key label
  (`{[fileName: string]: number}`), not `[key: string]`.
- **No `any`.** `@typescript-eslint/no-explicit-any` is an error. Use a specific type, or
  `unknown` narrowed by a type guard (see `lib/src/guards.ts`).
- **No wrapper types** — `string`/`number`/`boolean`, never `String`/`Number`/`Boolean`,
  and never as constructors. Avoid bare `Object` and `{}`; reach for `unknown`,
  `Record<string, T>`, or `object`.
- **Don't bake `| null` / `| undefined` into a type alias.** Add it at the use site.
- **Prefer optional `foo?: T`** over `foo: T | undefined`.
- **Prefer the simplest construct that works.** An explicit interface beats a clever
  `Pick`/mapped/conditional type — it reads better, tools can find references, and the
  evaluation rules won't shift under you.
- **Avoid return-type-only generics.** When calling an existing API that has one, specify
  the type parameter explicitly.
- Use a tuple (`[string, string]`) instead of inventing a `Pair` interface; use an inline
  object type when named fields read better.

### Assertions

`as` and `!` are banned outside test files, fixtures, and mocks. They silence the compiler
without inserting a runtime check, so they convert a type error into a crash.

```ts
// no
(x as Foo).foo();
y!.bar();

// yes
if (x instanceof Foo) x.foo();
if (y) y.bar();
```

Reach for a type guard, a generic, `in`-narrowing, or a properly-typed value. If a value
genuinely cannot be typed without an assertion, say so rather than quietly casting.

Test files, fixtures and mocks may use `as` freely.

## Variables and functions

- `const` by default, `let` only when reassigned, **never `var`**.
- One declaration per statement.
- **Top-level named functions use `function foo() {}`.** Callbacks and nested helpers use
  arrow functions — in a method body especially, since they inherit the outer `this`.
- **Never function expressions** (`function() {}` as a value). Arrow functions instead. The
  exceptions are generators and the rare case that must rebind `this`.
- **Concise arrow bodies only when the return value is used.** `promise.then(v => log(v))`
  leaks a return value into a `void` position; write the block form, or `void log(v)`.
- **Classes should not hold arrow-function properties** — except for an event handler that
  must be uninstallable, where the stable bound reference is the point.
- **Rest params over `arguments`**; spread over `Function.prototype.apply`. Never name
  anything `arguments`.
- **No side effects in default parameter values**, and keep them simple. Past a couple of
  optional parameters, take an options object.
- **Don't pass a named function straight to a higher-order function** unless you're certain
  of both signatures — `['11','5','10'].map(parseInt)` is the classic. Wrap it:
  `.map(n => Number(n))`.

## Classes

- **All properties declared at the top of the class**, above the methods, grouped with
  related config. Don't park a field next to the one method that reads it.
- **TS visibility keywords** (`private` / `protected`), not `#private` — `#` fields
  down-level badly. There are none in the codebase.
- **Never write `public`**; it's the default. The one exception is a non-readonly public
  parameter property in a constructor.
- **`readonly` by default**, on every field that isn't explicitly meant to be reassigned.
- **Initialize fields at declaration**; use parameter properties for plain dependency
  injection (`constructor(private readonly svc: Svc) {}`).
- **Drop empty constructors.** Keep one only if it has parameter properties, visibility
  modifiers, decorators, or is `private` to block instantiation.
- No semicolon after a class _declaration_; a class _expression_ assigned to a const does
  end with one.
- Getters must be pure — no observable state change. Don't write a getter/setter pair that
  only forwards to a private field; make the field public.
- Don't rely on dynamic dispatch of static methods, and never use `this` in a static
  context.
- Prefer a module-local function to a `private static` method.

## Control flow

- **Early returns and guard clauses over nesting.** Invert the condition, handle the edge
  case, `return`/`continue`/`break` — keep the happy path at the base indentation instead of
  wrapping it in `if/else` pyramids.
- **Always brace bodies.** A single-statement `if` may stay on one line (`if (x) x.foo();`)
  but must not span two lines unbraced.
- **`switch` needs a `default`**, placed last, even if empty. Non-empty cases end in
  `break`, `return`, or `throw` — no fallthrough.
- **`===` / `!==` everywhere**, with one exception: `== null` / `!= null` to test for null
  and undefined together.
- **`for…of` over arrays**; `Object.keys/values/entries` over objects. Never `for…in` on an
  array — it yields string indices. On a dict, `for…in` needs a `hasOwnProperty` guard.
- **Don't assign inside a control statement.** If it's genuinely wanted, double-parenthesize
  it to show it's deliberate.
- **`throw new Error('…')`** — always `new`, always an `Error` (or subclass), never a
  string, and never reject a promise with a non-Error. Non-Errors carry no stack trace.
- **In `catch`, assume the value is an `Error`.** Don't write defensive non-Error handling
  unless a specific API is known to violate that, and comment where it comes from.
- **Never leave an empty `catch {}`.** If doing nothing is right, the comment explains why.
- **Keep `try` blocks tight** — only the throwing call and what depends on it.

## Literals and coercion

- **Single quotes** for ordinary strings; backticks for interpolation and multi-line.
  Prettier enforces this (`singleQuote: true`) — run `pnpm format`, don't hand-fix.

  Strings containing an apostrophe stay double-quoted (Prettier picks the quote that needs fewer escapes).

- **No line continuations** (backslash at end of line inside a string). Concatenate or use a
  template literal.
- **`Number()` to parse numbers**, then check the result — `Number.isFinite`, or
  `Math.floor` / `Math.trunc` for integers. **Never `parseInt` / `parseFloat`** on base-10
  input: they ignore trailing garbage and hide malformed values. `parseInt` with an explicit
  radix is fine for non-base-10, after validating the input characters
- **Never unary `+`** to coerce a string to a number.
- `String(x)`, `Boolean(x)`, `!!x` are fine for coercion — but **never coerce an enum value
  to a boolean**. Compare it: `level !== SupportLevel.NONE`.
- **No redundant `!!`** in an `if`/`while`/`for` condition, which already coerces.
- Number prefixes are lowercase `0x` / `0o` / `0b`; no leading zeros otherwise.

## Async

- **Always `async`/`await` with `try`/`catch`.** Never chain `.then()` / `.catch()` /
  `.finally()`.
- Wrap deliberate fire-and-forget calls in `void`.

## Comments

- **`/** … */` for documentation** a caller should read; **`//` for implementation notes**.
- **Stack multi-line implementation comments as consecutive `//` lines**, not a `/* */`
  block.
- **Keep them short.** One tight comment beats a multi-paragraph block. Say what the code
  does and why; leave out the history, the alternatives you rejected, and the debugging
  story. If a comment passes ~10 lines, the design is the thing to reconsider.
- **Comments should add information the types don't already carry.** A comment restating
  the signature is noise.
- Every function gets a TSDoc block, including private helpers — see the `typedoc-comments` skill.
- Don't use `@override`, `@implements`, `@enum`, or `@private` as type annotations —
  TypeScript's own syntax covers all of them.

## Disallowed

`var` · `with` · `eval` / `new Function(string)` · `debugger` · `const enum` ·
`export default` from a `.ts` module · `export let` · `namespace` · `import x = require()` ·
`#private` fields · `new String/Number/Boolean` · modifying built-in prototypes ·
relying on automatic semicolon insertion · self-defined decorators (framework-provided
ones only) · APIs marked `@deprecated` (use the documented replacement).

## Checking your work

```bash
pnpm lint          # naming-convention, no-explicit-any, no as/!, tsdoc/syntax
pnpm type-check
```

`npx eslint <file>` is much faster than the full run when iterating on one file.

## Userscript-specific rules

- **Prefer a GM API over hand-written logic or a library** whenever one fits: `GM.addStyle`,
  `GM.addElement`, `GM.getValue`/`setValue`/`deleteValue`/`listValues`,
  `GM.addValueChangeListener`, `GM.xmlHttpRequest` (cross-origin requests), `GM.registerMenuCommand`,
  `GM.notification`, `GM.setClipboard`, `GM.openInTab`, `GM.download`, `GM.info`. Import them from
  `vite-plugin-monkey/dist/client` and list every one in the script's `grant` — autoGrant is off.
- **Keep stylesheets in a `.css` file** next to the module that injects them, imported as a string
  (`import css from './panel.css?inline'`) and added with `GM.addStyle`. Pass TypeScript values
  in as CSS custom properties rather than templating the stylesheet.
- **Reach the page through `win`** (`@userscripts/lib/env`), never bare `window`, when reading page
  globals or patching page prototypes. With any grant other than `none`, `window` is a sandbox proxy.
- **Expose console helpers with `exposeGlobal`** (`@userscripts/lib/expose`).
- **Log through `log`** (`@userscripts/lib/log`), configured once in `main.ts` with
  `configureLog(...)`. `no-console` is an error everywhere else.
