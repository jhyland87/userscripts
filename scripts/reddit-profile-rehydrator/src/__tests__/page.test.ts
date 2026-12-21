import { beforeEach, describe, expect, it } from 'vitest';
import {
  findFeed,
  hasNativeLoader,
  kindsForTab,
  parseProfileRoute,
  scanNativeItems,
  type ProfileTab,
} from '../page';
import type { Settings } from '../settings';

describe('parseProfileRoute', () => {
  it.each([
    ['/user/x', { username: 'x', tab: 'overview' }],
    ['/user/x/', { username: 'x', tab: 'overview' }],
    ['/u/x/', { username: 'x', tab: 'overview' }],
    ['/user/x/overview/', { username: 'x', tab: 'overview' }],
    ['/user/x/submitted/', { username: 'x', tab: 'posts' }],
    ['/user/x/SUBMITTED', { username: 'x', tab: 'posts' }],
    ['/user/x/comments', { username: 'x', tab: 'comments' }],
    ['/user/x/saved/', undefined],
    ['/r/pics/', undefined],
    ['/user/x/comments/abc/title/', undefined],
    ['/', undefined],
    ['/user//', undefined],
  ])('%s', (path, expected) => {
    expect(parseProfileRoute(path)).toEqual(expected);
  });
});

describe('kindsForTab', () => {
  const settings = (posts: boolean, comments: boolean): Settings => ({
    posts,
    comments,
    cache: true,
    hideBrokenMedia: false,
  });

  it.each<[ProfileTab, boolean, boolean, string[]]>([
    ['overview', true, true, ['post', 'comment']],
    ['overview', true, false, ['post']],
    ['overview', false, true, ['comment']],
    ['overview', false, false, []],
    ['posts', true, true, ['post']],
    ['posts', true, false, ['post']],
    ['posts', false, true, []],
    ['comments', true, true, ['comment']],
    ['comments', false, true, ['comment']],
    ['comments', true, false, []],
  ])('%s posts=%s comments=%s', (tab, posts, comments, expected) => {
    expect(kindsForTab(tab, settings(posts, comments))).toEqual(expected);
  });
});

describe('feed scanning', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  const mount = (html: string): Element => {
    document.body.innerHTML = html;
    const feed = document.querySelector('shreddit-feed');
    if (!feed) throw new Error('no feed');
    return feed;
  };

  it('scans posts and comments with dates and top-level elements', () => {
    const feed = mount(`<shreddit-feed>
      <article id="w1"><shreddit-post id="t3_abc" created-timestamp="2024-01-02T03:04:05.000000+0000"></shreddit-post></article>
      <shreddit-profile-comment comment-id="t1_xyz"><faceplate-timeago ts="2024-01-01T00:00:00.000Z"></faceplate-timeago></shreddit-profile-comment>
    </shreddit-feed>`);
    const items = scanNativeItems(feed);
    expect(items.map((item) => item.fullname)).toEqual(['t3_abc', 't1_xyz']);
    expect(items[0]?.createdUtc).toBe(Date.parse('2024-01-02T03:04:05.000Z') / 1000);
    expect(items[1]?.createdUtc).toBe(Date.parse('2024-01-01T00:00:00.000Z') / 1000);
    expect(items[0]?.element).toBe(feed.querySelector('#w1'));
    expect(items[1]?.element).toBe(feed.querySelector('shreddit-profile-comment'));
    for (const item of items) expect(item.element.parentElement).toBe(feed);
  });

  it('ignores elements inside a data-rpr wrapper', () => {
    const feed = mount(`<shreddit-feed>
      <article data-rpr="item"><shreddit-post id="t3_mine"></shreddit-post></article>
      <shreddit-post id="t3_real"></shreddit-post>
    </shreddit-feed>`);
    expect(scanNativeItems(feed).map((item) => item.fullname)).toEqual(['t3_real']);
  });

  it('skips elements without a valid fullname and omits missing dates', () => {
    const feed = mount(`<shreddit-feed>
      <shreddit-post id="not-a-fullname"></shreddit-post>
      <shreddit-post></shreddit-post>
      <shreddit-post post-id="T3_UPPER" created-timestamp="garbage"></shreddit-post>
      <shreddit-comment thingid="t1_c1"><time datetime="2024-05-05T00:00:00Z"></time></shreddit-comment>
    </shreddit-feed>`);
    const items = scanNativeItems(feed);
    expect(items.map((item) => item.fullname)).toEqual(['t3_upper', 't1_c1']);
    expect(items[0]).not.toHaveProperty('createdUtc');
    expect(items[1]?.createdUtc).toBe(Date.parse('2024-05-05T00:00:00Z') / 1000);
  });

  it.each([
    [
      'present',
      '<faceplate-partial src="/svc/shreddit/profiles/profile_overview-more-posts/new/"></faceplate-partial>',
      true,
    ],
    ['absent', '', false],
    ['unrelated partial', '<faceplate-partial src="/svc/other/"></faceplate-partial>', false],
  ])('hasNativeLoader when %s', (_name, inner, expected) => {
    const feed = mount(`<shreddit-feed>${inner}</shreddit-feed>`);
    expect(hasNativeLoader(feed)).toBe(expected);
  });

  it('findFeed prefers Reddit’s feed, then our own, then nothing', () => {
    expect(findFeed(document)).toBeUndefined();
    document.body.innerHTML = '<div data-rpr="feed" id="own"></div>';
    expect(findFeed(document)?.id).toBe('own');
    document.body.innerHTML += '<shreddit-feed id="native"></shreddit-feed>';
    expect(findFeed(document)?.id).toBe('native');
  });
});
