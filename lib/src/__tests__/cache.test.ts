import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readCache, writeCache } from '../cache';

const store = new Map<string, string>();
const localStorageStub = {
  getItem: (key: string): string | null => store.get(key) ?? null,
  setItem: (key: string, value: string): void => void store.set(key, value),
  removeItem: (key: string): void => void store.delete(key),
};

const isNumber = (value: unknown): value is number => typeof value === 'number';

beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', localStorageStub);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('readCache', () => {
  it('returns the stored entries', () => {
    store.set('k', '{"a":1,"b":2}');
    expect(readCache('k', isNumber)).toEqual({ a: 1, b: 2 });
  });

  it('returns {} for a missing key', () => {
    expect(readCache('k', isNumber)).toEqual({});
  });

  it.each(['{not json', '[1,2]', '"text"', '5', 'null'])('returns {} for %s', (raw) => {
    store.set('k', raw);
    expect(readCache('k', isNumber)).toEqual({});
  });

  it('drops entries that fail the guard', () => {
    store.set('k', '{"a":1,"b":"oops","c":null}');
    expect(readCache('k', isNumber)).toEqual({ a: 1 });
  });

  it('returns {} when storage is blocked', () => {
    vi.spyOn(localStorageStub, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readCache('k', isNumber)).toEqual({});
  });
});

describe('writeCache', () => {
  const ids = () => Object.keys(readCache('k', isNumber));

  it('stores an entry', () => {
    writeCache('k', 'a', 1, isNumber);
    expect(readCache('k', isNumber)).toEqual({ a: 1 });
  });

  it('makes a rewritten id the newest', () => {
    writeCache('k', 'a', 1, isNumber);
    writeCache('k', 'b', 2, isNumber);
    writeCache('k', 'a', 3, isNumber);
    expect(ids()).toEqual(['b', 'a']);
    expect(readCache('k', isNumber).a).toBe(3);
  });

  it('evicts the oldest entries beyond max', () => {
    for (const [id, value] of [
      ['a', 1],
      ['b', 2],
      ['c', 3],
    ] as const) {
      writeCache('k', id, value, isNumber, 2);
    }
    expect(ids()).toEqual(['b', 'c']);
  });

  it('keeps 200 entries by default', () => {
    for (let i = 0; i <= 200; i++) writeCache('k', `id${i}`, i, isNumber);
    expect(ids()).toHaveLength(200);
    expect(ids()[0]).toBe('id1');
  });

  it('drops invalid existing entries', () => {
    store.set('k', '{"bad":"x"}');
    writeCache('k', 'a', 1, isNumber);
    expect(JSON.parse(store.get('k') ?? '')).toEqual({ a: 1 });
  });

  it('swallows a failing write', () => {
    vi.spyOn(localStorageStub, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => writeCache('k', 'a', 1, isNumber)).not.toThrow();
  });
});
