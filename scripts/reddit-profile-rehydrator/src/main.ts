import { configureLog, log } from '@userscripts/lib/log';
import { GM } from 'vite-plugin-monkey/dist/client';
import { fetchArchivePage, type ArchivePage, type ItemKind } from './archive';
import { cacheKey, clearCache, readCache, writeCache } from './cache';
import { parseProfileRoute } from './page';
import { Rehydrator } from './rehydrator';
import { loadSettings, registerMenu, type Settings } from './settings';
import STYLE from './style.css?inline';

configureLog({ scopes: ['Reddit Profile Rehydrator'] });

/** Quiet time after the last page change before the feed is looked at again. */
const RECONCILE_DELAY_MS = 150;

/**
 * Load an archive page, through the cache when the user has it on.
 * @param settings - The user's settings.
 * @param kind - Posts or comments.
 * @param username - The redditor.
 * @param before - Only items older than this (epoch seconds).
 * @param preferred - Name of the service to try first.
 * @returns The page.
 */
async function loadPage(
  settings: Settings,
  kind: ItemKind,
  username: string,
  before?: number,
  preferred?: string,
): Promise<ArchivePage> {
  if (!settings.cache) return fetchArchivePage(kind, username, before, preferred);
  const key = cacheKey(kind, username, before);
  const cached = await readCache(key);
  if (cached) return cached;
  const page = await fetchArchivePage(kind, username, before, preferred);
  // An empty newest page may just be an archive lagging behind; ask again next time.
  if (page.data.length > 0 || before !== undefined) await writeCache(key, page);
  return page;
}

/**
 * Reddit Profile Rehydrator — entry point.
 *
 * Reddit navigates without reloading, so the page is watched: every change (and
 * scroll) re-checks which profile tab is open and lets its {@link Rehydrator}
 * catch up.
 * @returns Resolves once the watchers are installed.
 */
async function main(): Promise<void> {
  const settings = await loadSettings();
  void registerMenu(settings);
  if (!settings.posts && !settings.comments) return;
  void GM.addStyle(STYLE);
  if (settings.cache) void clearCache(true);

  let current: Rehydrator | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const sync = (): void => {
    timer = undefined;
    const route = parseProfileRoute(location.pathname);
    const same = current?.route.username === route?.username && current?.route.tab === route?.tab;
    if (!same) {
      current?.dispose();
      current = route && new Rehydrator(route, settings, { loadPage: boundLoad, requestReconcile });
      if (route) log.info(`restoring ${route.tab} of ${route.username}`);
    }
    current?.reconcile();
  };
  const requestReconcile = (): void => {
    timer ??= setTimeout(sync, RECONCILE_DELAY_MS);
  };
  const boundLoad = (
    kind: ItemKind,
    username: string,
    before?: number,
    preferred?: string,
  ): Promise<ArchivePage> => loadPage(settings, kind, username, before, preferred);

  new MutationObserver(requestReconcile).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('scroll', requestReconcile, { passive: true });
  sync();
}

void main();
