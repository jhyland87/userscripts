import { log } from '@userscripts/lib/log';
import { clamp } from '@userscripts/lib/math';
import { readStored, writeStored } from '@userscripts/lib/storage';
import { GM } from 'vite-plugin-monkey/dist/client';

/** How file diffs are collapsed: only noise, nothing, or everything. */
export type Mode = 'noise' | 'expand' | 'collapse';

/** Text size of the stats on pull request lists. */
export type ListFontSize = 'normal' | 'small';

/** One collapse mode's menu entry and ⌥⇧ hotkey. */
export interface ModeOption {
  readonly mode: Mode;
  readonly label: string;
  readonly hotkey: string;
}

/** The user's current choices. */
export interface Settings {
  /** Collapse mode; applies to this page load only. */
  mode: Mode;
  /** Show diffstats on pull request lists (persisted). */
  listStats: boolean;
  /** Also show list diffstats in GitHub's compact list view (persisted). */
  compactListStats: boolean;
  /** Add the change-size sorts to pull request lists (persisted). */
  sizeSort: boolean;
  /** Text size of the list stats (persisted). */
  listFontSize: ListFontSize;
  /** How many pull requests' stats load at once on a list (storage only). */
  listConcurrency: number;
}

/** What the menu commands call when chosen. */
export interface MenuActions {
  readonly setMode: (mode: Mode) => void;
  readonly setListStats: (enabled: boolean) => void;
  readonly setCompactListStats: (enabled: boolean) => void;
  readonly setSizeSort: (enabled: boolean) => void;
  readonly setListFontSize: (size: ListFontSize) => void;
  readonly clearStatCache: () => void;
}

// These are on unless their stored value is truthy, so an empty store means "on".
const LIST_STATS_OFF_KEY = 'listStatsDisabled';
const COMPACT_STATS_OFF_KEY = 'listStatsCompactDisabled';
const SIZE_SORT_OFF_KEY = 'listSizeSortDisabled';
const FONT_SIZE_KEY = 'listFontSize';
const CONCURRENCY_KEY = 'listConcurrency';

/** Default and upper limit for {@link Settings.listConcurrency}. */
export const DEFAULT_LIST_CONCURRENCY = 10;
export const MAX_LIST_CONCURRENCY = 25;

/** The list text sizes, in the order the menu command cycles through them. */
export const LIST_FONT_SIZES: ReadonlyArray<readonly [size: ListFontSize, label: string]> = [
  ['normal', 'Normal'],
  ['small', 'Small'],
];

export const MODE_OPTIONS: readonly ModeOption[] = [
  { mode: 'noise', label: 'Collapse noise', hotkey: 'N' },
  { mode: 'expand', label: 'Expand all files', hotkey: 'E' },
  { mode: 'collapse', label: 'Collapse all files', hotkey: 'C' },
];

export const settings: Settings = {
  mode: 'noise',
  listStats: true,
  compactListStats: true,
  sizeSort: true,
  listFontSize: 'normal',
  listConcurrency: DEFAULT_LIST_CONCURRENCY,
};

/**
 * Type guard for a stored list text size.
 * @param value - Any stored value.
 * @returns `true` when `value` is one of the known sizes.
 */
function isListFontSize(value: unknown): value is ListFontSize {
  return LIST_FONT_SIZES.some(([size]) => size === value);
}

/**
 * Accepts any stored value, so a "disabled" flag can be judged by truthiness.
 * @param value - Any stored value.
 * @returns `true` unless nothing is stored.
 */
function isPresent(value: unknown): value is NonNullable<unknown> {
  return value != null;
}

/**
 * Type guard for a stored number.
 * @param value - Any stored value.
 * @returns `true` for a finite number.
 */
function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Load the persisted settings into {@link settings}.
 * @returns Resolves once loaded.
 */
export async function loadSettings(): Promise<void> {
  settings.listStats = !(await readStored(LIST_STATS_OFF_KEY, isPresent));
  settings.compactListStats = !(await readStored(COMPACT_STATS_OFF_KEY, isPresent));
  settings.sizeSort = !(await readStored(SIZE_SORT_OFF_KEY, isPresent));
  settings.listFontSize = (await readStored(FONT_SIZE_KEY, isListFontSize)) ?? 'normal';
  const concurrency =
    (await readStored(CONCURRENCY_KEY, isFiniteNumber)) ?? DEFAULT_LIST_CONCURRENCY;
  settings.listConcurrency = clamp(Math.trunc(concurrency), 1, MAX_LIST_CONCURRENCY);
}

/**
 * Turn list diffstats on or off and persist the choice.
 * @param enabled - The new value.
 */
export function saveListStats(enabled: boolean): void {
  settings.listStats = enabled;
  void writeStored(LIST_STATS_OFF_KEY, !enabled);
}

/**
 * Turn list diffstats in the compact list view on or off and persist the choice.
 * @param enabled - The new value.
 */
export function saveCompactListStats(enabled: boolean): void {
  settings.compactListStats = enabled;
  void writeStored(COMPACT_STATS_OFF_KEY, !enabled);
}

/**
 * Turn the change-size sorts on or off and persist the choice.
 * @param enabled - The new value.
 */
export function saveSizeSort(enabled: boolean): void {
  settings.sizeSort = enabled;
  void writeStored(SIZE_SORT_OFF_KEY, !enabled);
}

/**
 * Set the list stats' text size and persist the choice.
 * @param size - The new size.
 */
export function saveListFontSize(size: ListFontSize): void {
  settings.listFontSize = size;
  void writeStored(FONT_SIZE_KEY, size);
}

/**
 * The size the menu command switches to next.
 * @param size - The current size.
 * @returns The following size, wrapping around.
 * @example
 * ```typescript
 * nextListFontSize('normal'); // 'small'
 * nextListFontSize('small'); // 'normal'
 * ```
 */
export function nextListFontSize(size: ListFontSize): ListFontSize {
  const index = LIST_FONT_SIZES.findIndex(([known]) => known === size);
  return LIST_FONT_SIZES[(index + 1) % LIST_FONT_SIZES.length]?.[0] ?? 'normal';
}

/**
 * A menu caption with a check mark (or matching blank) in front.
 * @param checked - Whether the entry is on.
 * @param label - The entry's text.
 * @returns The caption.
 * @example
 * ```typescript
 * caption(true, 'Collapse noise'); // '✓ Collapse noise'
 * ```
 */
export function caption(checked: boolean, label: string): string {
  return `${checked ? '✓' : '\u2003'} ${label}`;
}

/**
 * (Re)register the userscript menu so its check marks match {@link settings}.
 * Fixed ids make a re-registration update each entry in place.
 * @param actions - What each entry does when chosen.
 * @returns Resolves once the menu is registered.
 */
export async function renderMenu(actions: MenuActions): Promise<void> {
  try {
    for (const { mode, label, hotkey } of MODE_OPTIONS) {
      await GM.registerMenuCommand(
        caption(mode === settings.mode, `${label} (⌥⇧${hotkey})`),
        () => {
          actions.setMode(mode);
        },
        { id: `mode-${mode}` },
      );
    }
    await GM.registerMenuCommand(
      caption(settings.listStats, 'Enable diffstats on PR lists'),
      () => {
        actions.setListStats(!settings.listStats);
      },
      { id: 'list-stats' },
    );
    await GM.registerMenuCommand(
      caption(settings.compactListStats, 'Include diffstats in compact PR lists'),
      () => {
        actions.setCompactListStats(!settings.compactListStats);
      },
      { id: 'list-stats-compact' },
    );
    await GM.registerMenuCommand(
      caption(settings.sizeSort, 'Enable change sorting on PR lists'),
      () => {
        actions.setSizeSort(!settings.sizeSort);
      },
      { id: 'list-size-sort' },
    );
    const sizeLabel = LIST_FONT_SIZES.find(([size]) => size === settings.listFontSize)?.[1];
    await GM.registerMenuCommand(
      `\u2003 Text size on PR lists: ${sizeLabel ?? 'Normal'} (click to change)`,
      () => {
        actions.setListFontSize(nextListFontSize(settings.listFontSize));
      },
      { id: 'list-font-size' },
    );
    await GM.registerMenuCommand(
      '\u2003 Clear cached PR stats',
      () => {
        actions.clearStatCache();
      },
      { id: 'clear-stat-cache' },
    );
  } catch (err) {
    log.warn('failed to update the menu commands', err);
  }
}
