import { findMatchingSites, runSite } from './router';
import { configureLog, log } from '@userscripts/lib/log';
import { sites } from './sites';

configureLog({ sink: 'gm' });

/**
 * News Liberator — entry point.
 *
 * Runs every site module whose `@match` patterns fit the current page. Each
 * runs at document-start, independently of the others.
 */
const matched = findMatchingSites(sites, location.href);
log(
  'hostname',
  location.hostname,
  '— matched',
  matched.map((site) => site.name),
);

for (const site of matched) {
  void runSite(site);
}
