import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearStats, readStat, type StatEntry, writeStat } from '../stat-cache';

const CACHE_KEY = 'noise-free-diffstat-cache';
const store = new Map<string, string>();
const localStorageStub = {
  getItem: (key: string): string | null => store.get(key) ?? null,
  setItem: (key: string, value: string): void => void store.set(key, value),
  removeItem: (key: string): void => void store.delete(key),
};

const count = { add: 1, del: 2, files: 1 };
const entry: StatEntry = { patterns: 'p', totals: { code: count, noise: count } };

beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', localStorageStub);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('stat cache', () => {
  it.each<[string, StatEntry]>([
    ['a minimal entry', entry],
    ['a full entry', { ...entry, sha: 'abc', key: '+1 -2', paths: ['a.ts'] }],
  ])('round-trips %s', (_name, value) => {
    writeStat('/o/r/pull/1', value);
    expect(readStat('/o/r/pull/1')).toEqual(value);
  });

  it('returns undefined for an unknown id', () => {
    expect(readStat('/o/r/pull/9')).toBeUndefined();
  });

  it.each<[string, unknown]>([
    ['not an object', 'x'],
    ['no patterns', { totals: entry.totals }],
    ['bad totals', { patterns: 'p', totals: {} }],
    ['a numeric sha', { ...entry, sha: 1 }],
    ['a numeric key', { ...entry, key: 1 }],
    ['paths that are not a list', { ...entry, paths: 'a.ts' }],
    ['a non-string path', { ...entry, paths: [1] }],
  ])('ignores a stored entry with %s', (_name, value) => {
    store.set(CACHE_KEY, JSON.stringify({ id: value }));
    expect(readStat('id')).toBeUndefined();
  });
});

describe('clearStats', () => {
  it('forgets every cached entry and leaves other storage alone', () => {
    store.set('unrelated', 'keep');
    writeStat('/o/r/pull/1', entry);
    writeStat('/o/r/pull/2', entry);
    clearStats();
    expect(readStat('/o/r/pull/1')).toBeUndefined();
    expect(readStat('/o/r/pull/2')).toBeUndefined();
    expect(store.get('unrelated')).toBe('keep');
  });

  it('does not throw when storage is blocked', () => {
    vi.stubGlobal('localStorage', {
      removeItem: (): void => {
        throw new Error('blocked');
      },
    });
    expect(() => clearStats()).not.toThrow();
  });
});
