import { gmStore, resetGm } from '@userscripts/lib/testing/gm-stub';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ArchivePage } from '../archive';
import { cacheKey, clearCache, readCache, writeCache } from '../cache';
import { CACHE_TTL_MS } from '../config';

const page: ArchivePage = { service: 'PullPush', data: [{ id: 'a', created_utc: 1 }] };

beforeEach(() => resetGm());

describe('cacheKey', () => {
  it.each([
    ['post', 'Spez', undefined, 'cache:post:spez:'],
    ['comment', 'SPEZ', 1700, 'cache:comment:spez:1700'],
  ] as const)('%s %s %s', (kind, name, before, expected) => {
    expect(cacheKey(kind, name, before)).toBe(expected);
  });
});

describe('readCache / writeCache', () => {
  it('round-trips a page', async () => {
    await writeCache('cache:k', page, 1000);
    expect(await readCache('cache:k', 1000)).toEqual(page);
  });

  it.each([
    [CACHE_TTL_MS, true],
    [CACHE_TTL_MS + 1, false],
  ])('at %i ms old fresh=%s', async (age, fresh) => {
    await writeCache('cache:k', page, 1000);
    expect(await readCache('cache:k', 1000 + age)).toEqual(fresh ? page : undefined);
  });

  it('returns undefined when nothing is stored', async () => {
    expect(await readCache('cache:none')).toBeUndefined();
  });

  it.each([
    ['a string', 'junk'],
    ['no time', { page }],
    ['bad page', { time: 1, page: { service: 1, data: [] } }],
    ['bad data', { time: 1, page: { service: 'x', data: ['a'] } }],
  ])('ignores %s', async (_name, value) => {
    gmStore.set('cache:k', value);
    expect(await readCache('cache:k', 1)).toBeUndefined();
  });
});

describe('clearCache', () => {
  const seed = async (): Promise<void> => {
    await writeCache('cache:old', page, 0);
    await writeCache('cache:new', page, CACHE_TTL_MS);
    gmStore.set('settings:posts', true);
  };

  it('removes only cache: keys', async () => {
    await seed();
    expect(await clearCache()).toBe(2);
    expect([...gmStore.keys()]).toEqual(['settings:posts']);
  });

  it('removes only expired entries with onlyExpired', async () => {
    await seed();
    expect(await clearCache(true, CACHE_TTL_MS + 1)).toBe(1);
    expect([...gmStore.keys()].sort()).toEqual(['cache:new', 'settings:posts']);
  });

  it('removes an invalid entry when only expired are requested', async () => {
    gmStore.set('cache:bad', 'junk');
    expect(await clearCache(true)).toBe(1);
  });
});
