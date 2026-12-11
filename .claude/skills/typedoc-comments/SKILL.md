---
name: typedoc-comments
description: Write or fix TSDoc comment blocks in this monorepo — the required tag set and order, fenced @example formatting, @category/@group values, {@link} resolution, and module headers. Use when documenting a new function or type in lib/ or a userscript, when adding TSDoc to existing code, or when `pnpm lint` reports a tsdoc/syntax error.
paths: 'lib/**/*.ts, scripts/**/*.ts, tools/**/*.ts'
---

# TSDoc

`tsdoc/syntax` is an **ESLint error**, so malformed TSDoc fails `pnpm lint`. The plugin reads
the `tsdoc.json` next to each package's `package.json` (each one extends the root
`tsdoc.json`). A new package needs one too, or every custom tag fails.

## The rule

Document **every function**, including non-exported private helpers. Never use a `//` note
where a doc block belongs. Exported symbols get the full block; local helpers can be
shorter but still `/** … */`.

Test files, fixtures, and mocks get **no** TSDoc.

## Anatomy

Tag order, as used throughout `src/`:

```
summary → detail paragraphs → @remarks → @component → @category → @group
        → @typeParam → @param → @returns → @throws → @see → @example → @source
```

**No blank lines between tags.** A blank line inside the tag block splits the comment and
loses everything after it.

The canonical shape, from `lib/src/math.ts`:

````ts
/**
 * Clamp `value` into the inclusive range `[min, max]`.
 * @category Utilities
 * @group Math
 * @param value - The number to clamp.
 * @param min - Lower bound.
 * @param max - Upper bound.
 * @returns `value`, limited to the range.
 * @example
 * ```typescript
 * clamp(12, 0, 10); // 10
 * ```
 * @source
 */
export function clamp(value: number, min: number, max: number): number {
````

Details that matter:

- **Lead with one summary sentence.** `useFirstParagraphOfCommentAsSummary` is on, so the
  first paragraph is what appears in every listing and search result. Put the detail in
  later paragraphs or `@remarks`.
- **`@param name - description`** — the hyphen is required by TSDoc syntax.
- **`@source` is always the last tag.** It's a project custom tag declared in
  `tsdoc.json`; it renders the source link on the generated page.

## `@example` blocks

Every exported symbol gets one. **Always fence it** with ` ```typescript ` (or `bash`,
`json`, …). An unfenced example fails lint as soon as it contains `{`, `}` or `>`, because TSDoc
reads those as inline tags or HTML. Show **input and output**, not just a call:

````ts
 * @example
 * ```typescript
 * formatDuration(83);   // '1:23'
 * formatDuration(3723); // '1:02:03'
 * ```
````

For anything async, show the `await`. Write examples with single quotes.

## `@category` and `@group`

Shared or exported building blocks in `lib/` get both. Module-private helpers need neither.

- `@category` says what kind of thing it is. `Utilities` covers everything in `lib/`.
- `@group` says what domain it belongs to: `DOM`, `Storage`, `Logging`, `Environment`, `Math`,
  `Formatters`, `Page Globals`, `Routing`, `Debugging`, …

Reuse an existing value before inventing one:

```bash
grep -rho "@group [A-Za-z ]*" lib scripts | sed 's/ *$//' | sort | uniq -c | sort -rn
```

## `{@link}` — the most common warning source

`{@link X}` should point at an exported symbol. For module-private names, use backticks instead.

Links to exported siblings are encouraged (`{@link createLogger}`).

## Module headers

A file that owns a coherent area opens with a module block — it sets the page description
and turns on the category/group sections for that page:

```ts
/**
 * Quantity parsing and unit conversion utilities for handling different units of measurement.
 * @module
 * @categoryDescription Helpers
 * @group Quantity
 * @showGroups
 * @showCategories
 */
```

Name it (`@module Suppliers`, `@module types/labchem`) when the inferred name would be
unhelpful.

## Allowed tags

Standard TSDoc plus the custom tags declared in the root `tsdoc.json`: `@source`, `@todo`,
`@typeguard`, `@subcategory`, `@category`, `@group`, `@module`. **A tag not listed in `tsdoc.json`
fails `pnpm lint`** — add it to `tagDefinitions` _and_ `supportForTags` there before using
it.

## Fixing `tsdoc/syntax` errors

Real messages from this repo's config:

| Error                                                                          | Cause                           | Fix                                                                              |
| ------------------------------------------------------------------------------ | ------------------------------- | -------------------------------------------------------------------------------- |
| `tsdoc-undefined-tag: The TSDoc tag "@x" is not defined in this configuration` | Tag missing from `tsdoc.json`   | Use an existing tag, or declare it in both `tagDefinitions` and `supportForTags` |
| `tsdoc-param-tag-missing-hyphen`                                               | `@param a description`          | `@param a - description`                                                         |
| `tsdoc-escape-right-brace` / `tsdoc-malformed-inline-tag`                      | Literal `{` `}` in prose        | Wrap in backticks: `` `{ a: 1 }` ``                                              |
| `tsdoc-escape-greater-than` / `tsdoc-malformed-inline-tag` inside an example   | Unfenced `@example`             | Fence it with ` ```typescript `                                                  |
| Content vanishing from the generated page                                      | Blank line inside the tag block | Remove it — tags run contiguously                                                |

To check a single file, run `pnpm exec eslint <file>`. It's much faster than the full `pnpm lint`.

## Verify

```bash
pnpm exec eslint <files>   # fast, one file
pnpm lint                  # whole repo
```
