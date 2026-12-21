import { gmMenu, gmStore, resetGm } from '@userscripts/lib/testing/gm-stub';
import { beforeEach, describe, expect, it } from 'vitest';
import { writeCache } from '../cache';
import { loadSettings, registerMenu, type Settings } from '../settings';

const captions = (): string[] => Array.from(gmMenu.values(), (command) => command.caption);
const all = (value: boolean): Settings => ({
  posts: value,
  comments: value,
  cache: value,
  hideBrokenMedia: value,
});

beforeEach(() => resetGm());

describe('loadSettings', () => {
  it('has defaults', async () => {
    expect(await loadSettings()).toEqual({
      posts: true,
      comments: true,
      cache: true,
      hideBrokenMedia: false,
    });
  });

  it('reads stored values', async () => {
    gmStore.set('settings:posts', false);
    gmStore.set('settings:comments', false);
    gmStore.set('settings:cache', false);
    gmStore.set('settings:hide-broken-media', true);
    expect(await loadSettings()).toEqual({
      posts: false,
      comments: false,
      cache: false,
      hideBrokenMedia: true,
    });
  });

  it('ignores values of the wrong type', async () => {
    gmStore.set('settings:posts', 'no');
    gmStore.set('settings:hide-broken-media', 1);
    expect(await loadSettings()).toMatchObject({ posts: true, hideBrokenMedia: false });
  });
});

describe('registerMenu', () => {
  it.each([
    [true, 'ON'],
    [false, 'OFF'],
  ])('captions with every toggle %s', async (value, text) => {
    await registerMenu(all(value));
    expect(captions()).toEqual([
      `Restore hidden posts: ${text}`,
      `Restore hidden comments: ${text}`,
      `Cache archive responses: ${text}`,
      `Skip posts whose images are gone: ${text}`,
      'Clear cached archive responses',
    ]);
  });

  it('shows each setting independently', async () => {
    await registerMenu({ posts: true, comments: false, cache: true, hideBrokenMedia: false });
    expect(captions().slice(0, 4)).toEqual([
      'Restore hidden posts: ON',
      'Restore hidden comments: OFF',
      'Cache archive responses: ON',
      'Skip posts whose images are gone: OFF',
    ]);
  });

  it('the clear command empties the cache', async () => {
    await writeCache('cache:x', { service: 's', data: [] });
    await registerMenu(all(true));
    Array.from(gmMenu.values()).at(-1)?.onClick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(gmStore.has('cache:x')).toBe(false);
  });
});
