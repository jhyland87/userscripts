# News Liberator

A userscript (Tampermonkey / Greasemonkey / Violentmonkey) that removes paywalls and clutter from news sites. It's written in TypeScript with one module per site, and compiles to a single `dist/news-liberator.user.js`.

**Install:** [news-liberator.user.js](https://github.com/jhyland87/userscripts/releases/latest/download/news-liberator.user.js)

## Sites

all3dp, artnews, dailymail, dailyprogress, geeksforgeeks, hollywoodreporter, latimes, nikkei, nytimes, realpython, robbreport, rollingstone, sportico, theatlantic, theblaze, variety, washingtonpost, wired, wsj, wwd.

artnews, hollywoodreporter, robbreport, rollingstone, sportico, theblaze, variety and wwd share the Piano paywall fix in [`src/piano.ts`](src/piano.ts).

## Metadata

| Key       | Value                                                                                         |
| --------- | --------------------------------------------------------------------------------------------- |
| `@match`  | One per site module, generated from each module's `matches` (20 patterns)                     |
| `@grant`  | `unsafeWindow` (page globals such as `__NEXT_DATA__`), `GM_log` (all logging goes through it) |
| `@run-at` | `document-start`                                                                              |

## Layout

```
src/
  main.ts          entry: run every site whose @match fits the current URL
  router.ts        findMatchingSites / runSite
  types.ts         the Site interface
  piano.ts         Piano paywall guards shared by the Piano sites
  sites/           one module per site, plus index.ts (the registry)
test/
```

Generic helpers (DOM, page-global locking, `@match`, logging) come from `@userscripts/lib`.

## Adding a site

Create `src/sites/<name>.ts`:

```typescript
import type { Site } from '../types';

export const site: Site = {
  name: 'example', // must equal the file name
  matches: ['https://www.example.com/*'], // becomes @match in the userscript header
  run() {
    // the fixes for this site; reuse helpers from @userscripts/lib
  },
};
```

That's all. `src/sites/index.ts` finds the file with `import.meta.glob`, and `vite.config.ts` reads the same registry to write every site's `matches` into the `@match` header. Restart `pnpm dev` after adding a site so the header refreshes.

Routing uses the `@match` patterns themselves (`@userscripts/lib/match`), so the header and runtime can't drift apart.

## Development

```bash
pnpm --filter news-liberator test    # from the repo root (builds first)
pnpm --filter news-liberator build   # → dist/news-liberator.user.js
pnpm dev                              # inside this folder: hot-reloading dev install (HTTPS via mkcert)
```
