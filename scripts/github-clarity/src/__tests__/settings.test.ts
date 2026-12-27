import { log } from '@userscripts/lib/log';
import { gmMenu, gmStore, resetGm } from '@userscripts/lib/testing/gm-stub';
import { GM } from 'vite-plugin-monkey/dist/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  caption,
  loadSettings,
  type MenuActions,
  nextListFontSize,
  renderMenu,
  saveCompactListStats,
  saveListFontSize,
  saveListStats,
  saveSizeSort,
  settings,
} from '../settings';

const actions = (): MenuActions => ({
  setMode: vi.fn(),
  setListStats: vi.fn(),
  setCompactListStats: vi.fn(),
  setSizeSort: vi.fn(),
  setListFontSize: vi.fn(),
  clearStatCache: vi.fn(),
});

const captions = (): string[] => [...gmMenu.values()].map((command) => command.caption);

beforeEach(() => {
  resetGm();
  Object.assign(settings, {
    mode: 'noise',
    listStats: true,
    compactListStats: false,
    sizeSort: false,
    listFontSize: 'normal',
    listConcurrency: 10,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('caption', () => {
  it.each([
    [true, '✓ Collapse noise'],
    [false, '\u2003 Collapse noise'],
  ])('%s → %j', (checked, expected) => {
    expect(caption(checked, 'Collapse noise')).toBe(expected);
  });
});

describe('loadSettings', () => {
  it.each<[unknown, unknown, boolean, boolean]>([
    [undefined, undefined, true, true],
    [true, true, false, false],
    [false, false, true, true],
    ['yes', 1, false, false],
    ['', 0, true, true],
  ])('stored disabled %j / %j → %s / %s', async (statsOff, sortOff, listStats, sizeSort) => {
    if (statsOff !== undefined) gmStore.set('listStatsDisabled', statsOff);
    if (sortOff !== undefined) gmStore.set('listSizeSortDisabled', sortOff);
    await loadSettings();
    expect(settings).toMatchObject({ listStats, sizeSort });
  });
});

describe('list font size', () => {
  it.each<[unknown, string]>([
    [undefined, 'normal'],
    ['small', 'small'],
    ['normal', 'normal'],
    ['huge', 'normal'],
    [10, 'normal'],
  ])('stored %j loads as %s', async (stored, expected) => {
    if (stored !== undefined) gmStore.set('listFontSize', stored);
    await loadSettings();
    expect(settings.listFontSize).toBe(expected);
  });

  it('cycles through the sizes', () => {
    expect(nextListFontSize('normal')).toBe('small');
    expect(nextListFontSize('small')).toBe('normal');
  });

  it('updates and persists the size', () => {
    saveListFontSize('small');
    expect(settings.listFontSize).toBe('small');
    expect(gmStore.get('listFontSize')).toBe('small');
  });
});

describe('compact list stats', () => {
  it.each<[unknown, boolean]>([
    [undefined, true],
    [false, true],
    [true, false],
    ['yes', false],
    ['', true],
  ])('stored disabled=%j loads as %s', async (stored, expected) => {
    if (stored !== undefined) gmStore.set('listStatsCompactDisabled', stored);
    await loadSettings();
    expect(settings.compactListStats).toBe(expected);
  });

  it('updates and persists the flag', () => {
    saveCompactListStats(false);
    expect(settings.compactListStats).toBe(false);
    expect(gmStore.get('listStatsCompactDisabled')).toBe(true);
    saveCompactListStats(true);
    expect(settings.compactListStats).toBe(true);
    expect(gmStore.get('listStatsCompactDisabled')).toBe(false);
  });

  it('is toggled by its menu command', async () => {
    const menu = actions();
    await renderMenu(menu);
    gmMenu.get('list-stats-compact')?.onClick();
    expect(menu.setCompactListStats).toHaveBeenCalledExactlyOnceWith(true);
  });
});

describe('list concurrency', () => {
  it.each<[unknown, number]>([
    [undefined, 10],
    [4, 4],
    [1, 1],
    [0, 1],
    [-3, 1],
    [25, 25],
    [400, 25],
    [6.9, 6],
    ['8', 10],
    [Number.NaN, 10],
  ])('stored %j loads as %i', async (stored, expected) => {
    if (stored !== undefined) gmStore.set('listConcurrency', stored);
    await loadSettings();
    expect(settings.listConcurrency).toBe(expected);
  });
});

describe('saving', () => {
  it('updates and persists each flag', () => {
    saveListStats(false);
    saveSizeSort(true);
    expect(settings).toMatchObject({ listStats: false, sizeSort: true });
    expect(gmStore.get('listStatsDisabled')).toBe(true);
    expect(gmStore.get('listSizeSortDisabled')).toBe(false);
  });
});

describe('renderMenu', () => {
  it('registers eight commands with checks on what is on', async () => {
    await renderMenu(actions());
    expect(captions()).toEqual([
      '✓ Collapse noise (⌥⇧N)',
      '\u2003 Expand all files (⌥⇧E)',
      '\u2003 Collapse all files (⌥⇧C)',
      '✓ Enable diffstats on PR lists',
      '\u2003 Include diffstats in compact PR lists',
      '\u2003 Enable change sorting on PR lists',
      '\u2003 Text size on PR lists: Normal (click to change)',
      '\u2003 Clear cached PR stats',
    ]);
  });

  it('updates the entries in place', async () => {
    await renderMenu(actions());
    settings.mode = 'collapse';
    await renderMenu(actions());
    expect(gmMenu.size).toBe(8);
    expect(gmMenu.get('mode-collapse')?.caption).toBe('✓ Collapse all files (⌥⇧C)');
    expect(gmMenu.get('mode-noise')?.caption).toBe('\u2003 Collapse noise (⌥⇧N)');
  });

  it('wires each command to its action', async () => {
    const menu = actions();
    await renderMenu(menu);
    for (const id of ['mode-expand', 'list-stats', 'list-size-sort', 'list-font-size']) {
      gmMenu.get(id)?.onClick();
    }
    expect(menu.setMode).toHaveBeenCalledExactlyOnceWith('expand');
    expect(menu.setListStats).toHaveBeenCalledExactlyOnceWith(false);
    expect(menu.setSizeSort).toHaveBeenCalledExactlyOnceWith(true);
    expect(menu.setListFontSize).toHaveBeenCalledExactlyOnceWith('small');
    gmMenu.get('clear-stat-cache')?.onClick();
    expect(menu.clearStatCache).toHaveBeenCalledOnce();
  });

  it('warns instead of throwing when registration fails', async () => {
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => {});
    vi.spyOn(GM, 'registerMenuCommand').mockRejectedValue(new Error('nope'));
    await expect(renderMenu(actions())).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
  });
});
