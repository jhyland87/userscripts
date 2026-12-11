import { urlMatches } from '@userscripts/lib/match';
import { log } from '@userscripts/lib/log';
import type { Site } from './types';

/**
 * The sites whose `@match` patterns fit `href`.
 *
 * @param sites - Candidate sites.
 * @param href - Page URL, usually `location.href`.
 * @returns Matching sites, in input order.
 * @example
 * ```typescript
 * findMatchingSites(sites, 'https://wwd.com/fashion/').map((s) => s.name); // ['wwd']
 * ```
 * @category Core
 * @group Routing
 * @source src/router.ts
 */
export function findMatchingSites(sites: readonly Site[], href: string): Site[] {
  return sites.filter((site) => urlMatches(site.matches, href));
}

/**
 * Run one site, logging (not throwing) any failure so one broken site can't
 * affect another. Starts synchronously, so document-start hooks run in time.
 *
 * @param site - Site to run.
 * @returns Resolves when the site's `run` has settled.
 * @example
 * ```typescript
 * await runSite(site);
 * ```
 * @category Core
 * @group Routing
 * @source src/router.ts
 */
export async function runSite(site: Site): Promise<void> {
  log('running', site.name);
  try {
    await site.run();
  } catch (e) {
    log.error(site.name, 'handler failed:', e);
  }
}
