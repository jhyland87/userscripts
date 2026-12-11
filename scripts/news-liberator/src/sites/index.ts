import type { Site } from '../types';

// Every other file in this directory is a site module exporting `site`. Adding
// a file here is all it takes to add a site: the build picks it up for both the
// bundle and the generated `@match` header.
const modules = import.meta.glob<Site>(['./*.ts', '!./index.ts'], {
  eager: true,
  import: 'site',
});

/**
 * All site modules in `src/sites/`, sorted by file name.
 *
 * @category Core
 * @group Registry
 * @source src/sites/index.ts
 */
export const sites: readonly Site[] = Object.entries(modules)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, site]) => site);

/**
 * Every `@match` pattern of every site, in site order, without duplicates.
 * `vite.config.ts` writes these into the userscript header.
 *
 * @category Core
 * @group Registry
 * @source src/sites/index.ts
 */
export const matchPatterns: readonly string[] = [...new Set(sites.flatMap((site) => site.matches))];
