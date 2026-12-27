import { configureLog } from '@userscripts/lib/log';
import { GM } from 'vite-plugin-monkey/dist/client';
import { applyMode, ensureDiffPage } from './files';
import { applyListSort, clearListSort, ensureSortMenu } from './list-sort';
import { loadNoiseGlobs } from './noise';
import { applyListFontSize, ensureListStats, LIST_CSS, removeListStats } from './pr-list';
import { ensureCodeStat, fitStat } from './pr-stat';
import { hasFileDiffs } from './routes';
import {
  loadSettings,
  type ListFontSize,
  type MenuActions,
  type Mode,
  MODE_OPTIONS,
  renderMenu,
  saveCompactListStats,
  saveListFontSize,
  saveListStats,
  saveSizeSort,
  settings,
} from './settings';
import { clearStats } from './stat-cache';

configureLog({ scopes: ['GitHub Clarity'] });

const actions: MenuActions = {
  setMode: (mode: Mode): void => {
    settings.mode = mode;
    applyMode(true);
    void renderMenu(actions);
  },
  setListStats: (enabled: boolean): void => {
    saveListStats(enabled);
    if (enabled) ensureListStats();
    else removeListStats();
    void renderMenu(actions);
  },
  setCompactListStats: (enabled: boolean): void => {
    saveCompactListStats(enabled);
    ensureListStats();
    void renderMenu(actions);
  },
  setSizeSort: (enabled: boolean): void => {
    saveSizeSort(enabled);
    if (!enabled) clearListSort();
    ensureSortMenu();
    void applyListSort();
    void renderMenu(actions);
  },
  clearStatCache: (): void => {
    clearStats();
    // Drop the rendered list stats so the rows on screen are counted again.
    removeListStats();
    ensureListStats();
  },
  setListFontSize: (size: ListFontSize): void => {
    saveListFontSize(size);
    applyListFontSize();
    void renderMenu(actions);
  },
};

/**
 * Bring every feature up to date with the current page. Each step is a no-op
 * when it has nothing new to do, so this runs after every DOM change.
 */
function refresh(): void {
  applyMode();
  void ensureCodeStat();
  void ensureDiffPage();
  ensureListStats();
  ensureSortMenu();
  void applyListSort();
}

/**
 * Run `task` at most once per animation frame, however often it is requested.
 * @param task - What to run.
 * @returns A function that requests a run.
 */
function oncePerFrame(task: () => void): () => void {
  let pending = false;
  return () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      task();
    });
  };
}

/**
 * Switch collapse mode on ⌥⇧N / ⌥⇧E / ⌥⇧C while file diffs are shown.
 * @param event - The keydown event.
 */
function onKeydown(event: KeyboardEvent): void {
  if (!event.altKey || !event.shiftKey || event.metaKey || event.ctrlKey) return;
  if (!hasFileDiffs(location.pathname)) return;
  if (
    event.target instanceof Element &&
    event.target.closest('input, textarea, [contenteditable]')
  ) {
    return;
  }
  // Match on the physical key: on macOS, Option changes event.key (⌥⇧N yields "˜").
  const option = MODE_OPTIONS.find(({ hotkey }) => event.code === `Key${hotkey}`);
  if (!option) return;
  event.preventDefault();
  actions.setMode(option.mode);
}

/**
 * Load the stored settings and globs, then start watching the page.
 * @returns Resolves once the script is running.
 */
async function main(): Promise<void> {
  await Promise.all([loadSettings(), loadNoiseGlobs()]);
  void GM.addStyle(LIST_CSS);
  applyListFontSize();

  // GitHub navigates client-side, so every feature follows DOM changes.
  new MutationObserver(oncePerFrame(refresh)).observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  document.addEventListener('keydown', onKeydown);
  window.addEventListener('resize', oncePerFrame(fitStat));
  window.addEventListener('hashchange', () => {
    ensureSortMenu();
    void applyListSort();
  });

  refresh();
  void renderMenu(actions);
}

void main();
