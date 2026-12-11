# <img src="assets/icon.svg" width="40" height="40" alt="" align="top"> Amazon Wishlist Search

A userscript that adds a search box to Amazon's **Add to List** wishlist popover,
so you can filter long wishlist menus by typing. Clicking a list adds the item
in place — the popover stays open, so you can add to several lists in one go —
and it optionally keeps a "Previously selected" group of your most-used lists at
the top.

![Amazon Wishlist Search demo](assets/amazon-wishlist-search-demo-480.Aug-25-2026.gif)

## Install

Install a userscript manager (Tampermonkey, Violentmonkey, or Greasemonkey),
then open:

https://github.com/jhyland87/userscripts/releases/latest/download/amazon-wishlist-search.user.js

The manager will offer to install it. After that it **auto-updates**: the
script's `@updateURL`/`@downloadURL` point at that always-latest release link,
so your manager picks up new releases automatically.

### Migrating from the old repo

This script used to live in `jhyland87/userscript-amazon-wishlist-search`. Installs
from there keep their old `@updateURL` until a final release in that repo points
here. To switch sooner, install from the link above. The `@name` and `@namespace`
are unchanged, so userscript managers treat it as the same script: it replaces the
old install in place and keeps its settings.

## Development

This package lives in the [jhyland87/userscripts](https://github.com/jhyland87/userscripts)
monorepo and uses its shared `lib/` and `tools/`. Run from the repo root:

```bash
pnpm install
pnpm --filter amazon-wishlist-search test         # builds, then runs the suite
pnpm --filter amazon-wishlist-search type-check
pnpm --filter amazon-wishlist-search build        # -> dist/amazon-wishlist-search.user.js
pnpm dev                                          # inside this folder: hot-reloading dev install
```

The metadata block (`@name`, `@include`, `@grant`, ...) is generated from
[`vite.config.ts`](./vite.config.ts); edit it there. The version comes from
`package.json`. The dev server runs over HTTPS (mkcert) because Amazon blocks
HTTP dev scripts as mixed content. Releases are cut by the monorepo's release
workflow.

GM APIs are replaced in tests by the shared in-memory fake
`@userscripts/lib/testing/gm-stub`. Tests live in [`test/`](./test):

- `wishlist-api.test.ts`: request bodies built byte-for-byte against captured
  requests, and every response case classified from real recorded bodies in
  `test/fixtures/`.
- `wishlist-client.test.ts`: origin-relative requests, headers, CSRF token
  rotation, a single retry on a rejected token, and one request at a time.
- `metadata.test.ts`: the built `dist/*.user.js` metadata (version, update URLs,
  exact `@grant` list, the five `@include` rules).
- `search.test.ts`, `observer.test.ts`, `add-interceptor.test.ts`: DOM tests under
  [happy-dom](https://github.com/capricorn86/happy-dom) against a mock popover
  from `test/popover-fixture.ts`.

## Project structure

```
src/
  main.ts             Entry point; wires everything up
  config.ts           CONFIG values, DOM SELECTORS, endpoint paths
  dom.ts              Live-popover DOM helpers
  *-state.ts          Persisted on/off toggles (regex, debug, frequent, multi-add)
  frequencies.ts      Selection-frequency + blocklist tracking (persisted)
  frequent-section.ts "Previously selected" group + its inline controls
  add-interceptor.ts  Captures row clicks so items are added in place
  wishlist-api.ts     Request bodies and response classification (no DOM)
  wishlist-client.ts  fetch, request queues, CSRF token rotation, timeouts
  wishlist-index.ts   Cached index of every list, so search sees unloaded ones
  synthetic-rows.ts   Rows for indexed lists Amazon hasn't paged in yet
  page-params.ts      Reads ASIN / token / session values off the product page
  row-status.ts       The per-row status badge
  icons.ts            Inline SVG icons for the injected UI
  result-count.ts     "N results" notice element
  name-match.ts       List-name normalization + match locating (no DOM)
  search.ts           Search + debounce + highlight logic
  styles.css          Stylesheet for the injected UI
  styles.ts           Injects styles.css, plus the icon variables it reads
  inject.ts           Builds and inserts the search UI
  observer.ts         MutationObserver + ESC handling
  types/index.ts      Shared interfaces and types
test/                 Vitest suites; fixtures/ holds real Amazon responses
```

Logging, GM storage, persisted flags, `el()` and the regex helpers come from
`@userscripts/lib`.

## Configuration

Behaviour is controlled by `CONFIG` in [`src/config.ts`](./src/config.ts):
debounce delay, max results shown, regex mode, and the frequent-lists group.
Every persisted value's storage key lives in `STORAGE_KEYS` in the same file.
Values are kept in the userscript manager's storage (`GM.getValue`/`GM.setValue`),
so they're shared across Amazon domains and stay in sync between open tabs. When the frequent-lists group is enabled, a `window.clearWishlistHistory()`
helper is exposed in the console to reset it.

### Searching lists that haven't loaded yet

Amazon loads the popover 25 lists at a time, so with a couple of hundred lists
the last ones take several seconds to arrive. To search them all straight away,
the script keeps an index of every list:

- The first time the popover opens, the script fetches every page of lists in
  the background (the same requests Amazon's popover makes) and saves the
  result in the userscript manager's storage, per Amazon domain.
- A search matches against that index too. A list Amazon hasn't loaded yet
  shows up as a normal row, and clicking it adds the item the same way. If that
  add fails, the ⚠ hands it to Amazon: the script waits for Amazon to load the
  real row and clicks that.
- While the index is fresh, "0 results" and "Showing N of M" appear
  immediately instead of after "Searching…".
- The index is fetched again when it's more than a day old
  (`CONFIG.listIndexTtlMs`), or when Amazon shows a list the index doesn't
  have. A stale index is still searched; only the "Searching…" wait comes back.
  If the fetch fails, search works the way it did before.

`wishlistSearchDebug()` reports the index's size, age and freshness under
`search.listIndex`.

### Adding to several lists at once

Normally, picking a list hands you off to Amazon: a confirmation modal opens and
the popover closes, so adding one item to three lists means opening the popover
three times. Instead, the click is intercepted and the item is added directly:

- The row shows a spinner, then a green **✓** — and the popover stays open, so
  you can immediately pick another list.
- Hover a ✓ to turn it into an **↩**; clicking that takes the item back off that
  list. The undo looks up the item's entry on that list's page first, since
  Amazon gives each list its own ID for the item. If the page lacks Amazon's
  session or marketplace ID, the ✓ stays put with no undo arrow rather than
  offering a button that would fail (`wishlistSearchDebug()` reports
  `sessionIdFound` / `merchantIdFound`).
- If a request fails, the row shows a **⚠** instead. Clicking it hands the add
  back to Amazon's own flow, so there's always a way through. Hover it for the
  reason.
- Only confirmed adds count toward the "Previously selected" group, and an undo
  takes the count back off.

If Amazon ever changes the endpoint, turn the whole thing off and you get the
stock behaviour back:

```js
wishlistSearchMultiAdd(false); // back to Amazon's confirmation modal
wishlistSearchMultiAdd(true); // add in place (default)
wishlistSearchMultiAdd(); // return the current state, unchanged
```

The setting persists across refreshes and takes effect on the next click — no
need to reopen the popover.

### Managing the "Previously selected" group

The group starts **collapsed** — just the label with a **▸** caret — so a long
list of remembered wishlists can't push the search box out of view. Click the
label to expand it; that lasts until you close the popover, and the next open
starts collapsed again. Typing in the search box expands the group automatically
for as long as the search is running, so matches inside it are never hidden from
you. `CONFIG.collapseFrequentLists` sets the state every open starts from.

The group can be managed inline — the controls stay hidden until you hover:

- Hover a row → an **✕** removes just that list from the group; a **trash** icon
  also blocks it from ever reappearing there.
- Hover the **Previously selected** label → an **✕** clears the whole group; a
  **toggle** turns the feature off. While off, the label stays (struck through,
  italic) with just the toggle — click it (or run `wishlistSearchFrequent(true)`)
  to turn it back on.
- The userscript manager's menu (e.g. the Tampermonkey toolbar icon) has a
  **Show "Previously selected" lists** entry that toggles the feature too; its
  ✓/✗ shows the current state. While the group is on and has history, a
  **Clear "Previously selected" lists (N)** entry appears beside it, where N is
  how many lists it would clear.

```js
wishlistSearchFrequent(true); // enable the group (persists across refreshes)
wishlistSearchFrequent(false); // disable it
wishlistSearchFrequent(); // return the current state, unchanged
```

### Regex search

A small icon inside the right edge of the search box toggles regex mode
(persists across refreshes):

- **`Txt`** (default) — your text is matched literally (case-insensitive).
- **`(.*)`** — your text is treated as a regular expression; a `/pattern/flags`
  form is honoured too, and an incomplete pattern falls back to a literal match
  while you type.

`CONFIG.regexSearchDefault` sets whether the toggle starts on.

### Debug logging

`CONFIG.debug` is the compile-time default, but you can toggle debug logging at
runtime from the browser console — the choice is saved to the script's storage and
persists across refreshes (overriding the default):

```js
wishlistSearchDebug(true); // enable verbose logging
wishlistSearchDebug(false); // disable it
wishlistSearchDebug(); // print a selector/state snapshot (flag unchanged)
```

Every call also returns a snapshot of which selectors are currently matching,
useful for diagnosing why the input might not appear.
