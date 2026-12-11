---
name: writing-tests
description: How to write and refactor unit tests in this monorepo (Vitest) — where tests live, the GM API fake, the no-network rule, parametrized tables (it.each / it.for) over loops, and when concurrency is safe. Use when adding tests for a userscript or lib helper, converting loops of cases into tables, mocking GM.* or the page window, or deciding whether a suite can run concurrently.
paths: '**/__tests__/**, **/test/**'
---

# Writing tests

Hand a "write tests for X" task to the `test-writer` agent; use this skill for the conventions.

## Where tests live and how they run

- Tests belong to their package. Unit tests go in `<pkg>/src/**/__tests__/*.test.ts` and
  build-level tests in `<pkg>/test/*.test.ts`. Never put a package's tests at the root.
- Run them through the package: `pnpm test:pkg <name>`, or `pnpm test` inside the folder. That
  runs `vite build` first, which `test/metadata.test.ts` needs, and loads `tools/vitest.setup.ts`.
- Each package has its own `vitest.config.ts` built with `defineProjectConfig`, so bare `vitest`
  inside a package works too. The root config only lists the packages as `projects`.
- `globals: true` is on. Tests are exempt from TSDoc and may use `as` / `!`.

## 0. No external calls — ever

`tools/vitest.setup.ts` replaces `fetch` with a function that **throws** unless a test mocks it.
Anything else that leaves the process must be mocked as well, `GM.xmlHttpRequest` included.

### GM APIs

`vite-plugin-monkey/dist/client` is aliased to `lib/testing/gm-stub.ts`, an in-memory fake that
covers `GM.getValue`, `setValue`, `deleteValue`, `listValues`, `addValueChangeListener`,
`addStyle`, `addElement`, `registerMenuCommand`, `unregisterMenuCommand` and `unsafeWindow`.

```ts
import { emitRemoteChange, gmMenu, gmStore, resetGm } from '@userscripts/lib/testing/gm-stub';

beforeEach(() => {
  resetGm();
  vi.resetModules(); // when the module under test caches state at import time
});

it('follows another tab', async () => {
  const { flag } = await import('../settings');
  await flag.load();
  emitRemoteChange('key', true);
  expect(flag.get()).toBe(true);
});
```

If a test needs a GM API the fake doesn't have, add it to `lib/testing/gm-stub.ts`, the single
shared fake. Don't stub it per test.

### The page window

`win` from `@userscripts/lib/env` is the real `window` under test, because there is no
`unsafeWindow`. Use `Reflect.set(window, …)` to seed page globals, and remove them again in
`afterEach`.

### DOM

Put `// @vitest-environment happy-dom` on the first line of DOM test files, unless the package's
`vitest.config.ts` already defaults to happy-dom. happy-dom ignores some event init fields
(`WheelEvent` modifier keys, for example), so pass a plain object cast to the event type when
you need them.

## 1. Prefer tables over native loops

Whenever a test repeats the same assertion over a list of cases, use a **parametrized
table** instead of a native `for` / `forEach`. Tables give one reported test per case
(so a failure names the offending input), and read as data.

### `it.each` / `test.each` — array or tuple rows, printf labels

```ts
// ❌ one opaque test; first failure hides the rest, and the message won't say which input
it('classifies grades', () => {
  for (const input of ['ACS', 'ACS Grade', 'A.C.S.']) {
    expect(parseGrade(input)).toBe('ACS Grade');
  }
});

// ✅ one test per case, each labelled by its input
it.each(['ACS', 'ACS Grade', 'A.C.S.'])('classifies %j as ACS Grade', (input) => {
  expect(parseGrade(input)).toBe('ACS Grade');
});

// tuple rows spread into args:
it.each([
  ['Low', 'Low Grade'],
  ['Impure', 'Impure'],
])('%s → %s', (input, expected) => {
  expect(parseGrade(input)).toBe(expected);
});
```

Label placeholders: `%s` string, `%j` JSON (best for showing the raw input), `%i`/`%d`
number, `%o` object, `%#` the row index.

### `describe.each` — parametrize a whole block

Use it to fan a group of assertions across a dataset (e.g. per-site, per-fixture):

```ts
describe.each(Object.entries(GRADE_CORPUS))('%s', (expected, cases) => {
  it.each(cases.successful)('classifies %j', (input) => {
    expect(parseGrade(input)).toBe(expected);
  });
});
```

### `it.for` / `describe.for` — object rows with `$`-interpolation

`.for` passes each row **as a single argument** (instead of spreading it) and exposes
the `TestContext` as the second arg. It's the right choice for **object** cases, and it
lets the title reference fields with `$prop`:

```ts
const nearMisses = Object.entries(GRADE_CORPUS).flatMap(([grade, { unsuccessful }]) =>
  unsuccessful.map((input) => ({ grade, input })),
);

it.for(nearMisses)('$input (near-miss for $grade) falls through to Ungraded', ({ input }) => {
  expect(parseGrade(input)).toBe('Ungraded');
});
```

Rule of thumb: **`.each` for arrays/tuples** (spread args, `%`-labels); **`.for` for
objects** (single arg, `$field` labels).

### Flatten nested loops with `flatMap`

A loop-in-a-loop of cases becomes one table built with `flatMap` (as in `nearMisses`
above) — one flat list of `{ ...context, case }` rows fed to a single `it.for`. Prefer
this over nested `describe.each`+`it.each` when the inner assertion is uniform.

### Guard empty tables with `runIf`, not an `if` wrapper

`it.each` / `it.for` / `describe.each` **throw on an empty array**. When a row's case
list can be empty, gate the table with `it.runIf(cond)` (or `it.skipIf(cond)`) — never
wrap the whole test in a plain `if`. `runIf` reads as one statement and keeps the gated
case reported (as skipped) instead of silently vanishing:

```ts
// ❌ wrapping the test in a conditional
if (cases.unsuccessful.length > 0) {
  it.each(cases.unsuccessful)('does not classify %j', (input) => {
    /* … */
  });
}

// ✅ gate the table itself — chains before .each / .for
it.runIf(cases.unsuccessful.length > 0).each(cases.unsuccessful)(
  'does not classify %j',
  (input) => {
    /* … */
  },
);
```

`runIf(cond)` runs the test(s) only when `cond` is true; `skipIf(cond)` is the inverse.
Both chain before `.each` / `.for`, before `describe`, and before a plain body
(`it.runIf(isCI)('…', () => {})`). Use them for any conditional test, not just empty
tables — a bare `if` around a test is almost always better expressed as `runIf`/`skipIf`.

### When NOT to convert

Keep a native loop when it isn't a table of independent cases:

- **Setup / seeding**: building fixtures, seeding a store, priming a cache.
- **Loops inside a single logical assertion** (e.g. summing, collecting, then one
  `expect` on the aggregate).
- **Order-dependent steps** where each iteration depends on the previous.

Converting these to `.each` would change meaning or fragment one assertion into many.

## 2. Concurrency

A file's tests run sequentially by default. Marking a suite concurrent parallelizes within it:

```ts
describe.concurrent('parseGrade', () => {
  it('…', () => {
    /* … */
  });
});
// or per-test:
it.concurrent('…', () => {
  /* … */
});
// combined with a table:
it.each(cases)('%j', (input) => {
  /* … */
}); // inside a concurrent describe
```

### Do NOT destructure `{ expect }` from `.each`

`globals: true` is set, so `expect` is **ambient** — just call it. It works inside
concurrent tests for normal matchers (`toBe`, `toEqual`, `toBeTypeOf`, …); only
**snapshot** matchers (`toMatchSnapshot` / `toMatchInlineSnapshot`) need the per-test
`expect` from the context argument.

And beware the table-API difference (verified in this repo's Vitest):

- **`it.each` / `test.each` pass the callback only the row values — NO context.**
  Writing `it.each(rows)('…', (a, b, { expect }) => …)` destructures `undefined` and
  throws `Cannot destructure property 'expect'`. Just use the ambient `expect`.
- **`it.for` / `test.for` DO pass the test context as the second argument**, so
  `it.for(rows)('$x', (row, ctx) => …)` can reach `ctx.expect` when you actually need
  it (i.e. concurrent snapshots).

Rule: in concurrent parametrized tests use the **ambient `expect`** and pick `.each`
vs `.for` by the array-vs-object rule above — don't wire up a context arg unless you're
taking a snapshot (then use `.for`).

### Only when the suite is isolated

Apply concurrency **only** to suites with no shared mutable state, such as pure functions like
`lib/src/math.ts`, `regex.ts`, `match.ts` and `guards.ts`. **Do not** make a suite concurrent
when it:

- calls `vi.useFakeTimers()` / advances timers,
- customizes the shared `fetch` mock or the GM fake (`gmStore`, `gmMenu`, which are shared
  across the whole file),
- relies on `vi.mock` module state, spies reset in `beforeEach`, or on test ordering,
- touches `document` or `window`.

When unsure, leave it sequential. A flaky concurrent suite is worse than a slightly
slower one.

## 3. Use the right matcher for the assertion

### Runtime type checks: `toBeTypeOf`, not `expect(typeof …)`

For asserting a **runtime** value's `typeof`, use the dedicated matcher — it reads
clearer and reports a better diff:

```ts
// ❌
expect(typeof host).toBe('string');
expect(typeof result.arrayBuffer).toBe('function');
// ✅
expect(host).toBeTypeOf('string');
expect(result.arrayBuffer).toBeTypeOf('function');
```

`.not` and custom messages carry over — the message belongs on `expect`, not the
matcher:

```ts
expect(x).not.toBeTypeOf('string');
expect(fn, `scorer "${name}" is not a function`).toBeTypeOf('function');
```

Valid arguments are the `typeof` strings: `'string' | 'number' | 'bigint' |
'boolean' | 'symbol' | 'undefined' | 'object' | 'function'`.

### `expectTypeOf` is a different tool (compile-time)

`expectTypeOf(x).toEqualTypeOf<T>()` asserts **static types**, checked only when
Vitest runs with `--typecheck` and `test.typecheck` is enabled in the config. This
repo does **not** enable typecheck, so an `expectTypeOf` assertion here compiles to a
runtime no-op and verifies nothing. Do **not** use it to replace a runtime
`expect(typeof …)` check — that would silently drop the assertion. Reach for
`expectTypeOf` only in a dedicated `*.test-d.ts` type suite with typecheck turned on.

## Verify

```bash
pnpm test:pkg <name>       # the package you changed
pnpm test                  # every package, before you're done
pnpm test:coverage         # v8 coverage across lib + scripts
```

Converting a loop into a table must not change behavior: the same inputs, asserted the same way.
If the reported case count changes unexpectedly, a case was probably dropped or duplicated.
