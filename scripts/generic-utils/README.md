# Generic Utils

Debugging helpers for the DevTools console, available on every page.

**Install:** [generic-utils.user.js](https://github.com/jhyland87/userscripts/releases/latest/download/generic-utils.user.js)

## Console helpers

| Function                                                   | What it does                                                                                                                                                                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `findProperty(obj, target, findAll = false)`               | Recursively search an object for keys matching `target` (a name, a RegExp, or a list of either). Returns `{ property, value }` with a pasteable accessor path, or `null`; with `findAll`, an array of every match. |
| `findCustomWindowProps(options?)`                          | Names of the globals the page added to `window`, found by comparing against a clean iframe window.                                                                                                                 |
| `findCustomWindowEntries(options?)`                        | The same globals, with their values.                                                                                                                                                                               |
| `getCustomWindowProperties(win?)`, `findWindowProps(win?)` | The original names of the two functions above.                                                                                                                                                                     |

```js
findProperty(window.__NEXT_DATA__, 'accessToken');
// { property: 'props.pageProps.session.accessToken', value: '…' }

findProperty(window, /^__/, true).map((m) => m.property);

findCustomWindowProps();
// ['__NEXT_DATA__', 'dataLayer', 'ga', …]
```

## Metadata

| Key       | Value                                                                                         |
| --------- | --------------------------------------------------------------------------------------------- |
| `@match`  | `*://*/*`                                                                                     |
| `@grant`  | `unsafeWindow`, so the helpers are installed on the page's own window, where the console runs |
| `@run-at` | `document-idle`                                                                               |

## Development

```bash
pnpm --filter generic-utils test    # from the repo root
pnpm --filter generic-utils build   # → dist/generic-utils.user.js
```

## Original script

`legacy/generic-utils.userscript.js` is the hand-written JavaScript this package was ported from, kept for
reference. It is not built or released; delete it once you no longer need it.
