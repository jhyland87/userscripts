import { describe, expect, it, vi } from 'vitest';
import {
  fetchArchivePage,
  parseComment,
  parsePage,
  parsePost,
  SERVICES,
  type JsonRequest,
} from '../archive';

const [arctic, pullpush] = SERVICES;
const META = 'meta-app=reddit-profile-rehydration-userscript';

describe('SERVICES buildUrl', () => {
  it.each([
    [
      'post',
      undefined,
      `https://arctic-shift.photon-reddit.com/api/posts/search?author=Bob&limit=100&sort=desc&${META}`,
    ],
    [
      'comment',
      undefined,
      `https://arctic-shift.photon-reddit.com/api/comments/search?author=Bob&limit=100&sort=desc&${META}`,
    ],
    [
      'post',
      1700,
      `https://arctic-shift.photon-reddit.com/api/posts/search?author=Bob&limit=100&sort=desc&${META}&before=1700`,
    ],
    [
      'comment',
      1700,
      `https://arctic-shift.photon-reddit.com/api/comments/search?author=Bob&limit=100&sort=desc&${META}&before=1700`,
    ],
  ] as const)('Arctic Shift %s before=%s', (kind, before, expected) => {
    expect(arctic?.name).toBe('Arctic Shift');
    expect(arctic?.buildUrl(kind, 'Bob', before)).toBe(expected);
  });

  it.each([
    [
      'post',
      undefined,
      'https://api.pullpush.io/reddit/search/submission/?author=Bob&size=100&sort=desc&sort_type=created_utc',
    ],
    [
      'comment',
      undefined,
      'https://api.pullpush.io/reddit/search/comment/?author=Bob&size=100&sort=desc&sort_type=created_utc',
    ],
    [
      'post',
      1700,
      'https://api.pullpush.io/reddit/search/submission/?author=Bob&size=100&sort=desc&sort_type=created_utc&before=1700',
    ],
    [
      'comment',
      1700,
      'https://api.pullpush.io/reddit/search/comment/?author=Bob&size=100&sort=desc&sort_type=created_utc&before=1700',
    ],
  ] as const)('PullPush %s before=%s', (kind, before, expected) => {
    expect(pullpush?.name).toBe('PullPush');
    expect(pullpush?.buildUrl(kind, 'Bob', before)).toBe(expected);
  });
});

describe('parsePost', () => {
  it('parses the basics with a string created_utc', () => {
    const post = parsePost({
      id: 'abc',
      created_utc: '1700000000.9',
      title: 'Hi',
      subreddit: 'pics',
      author: 'bob',
      permalink: '/r/pics/comments/abc/hi/',
      score: 5,
      num_comments: '3',
      selftext: 'body',
      url: 'https://example.com',
      domain: 'example.com',
      over_18: true,
      link_flair_text: 'Flair',
    });
    expect(post).toMatchObject({
      kind: 'post',
      fullname: 't3_abc',
      createdUtc: 1_700_000_000,
      title: 'Hi',
      score: 5,
      numComments: 3,
      over18: true,
      flair: 'Flair',
      expectsMedia: false,
      images: [],
    });
    expect(post).not.toHaveProperty('removedBy');
    expect(post).not.toHaveProperty('videoUrl');
  });

  it('falls back to a built permalink', () => {
    expect(parsePost({ id: 'abc', created_utc: 1, subreddit: 'pics' })?.permalink).toBe(
      '/r/pics/comments/abc/',
    );
  });

  it.each([
    ['no id', { created_utc: 1 }],
    ['empty id', { id: '', created_utc: 1 }],
    ['no date', { id: 'a' }],
    ['empty date string', { id: 'a', created_utc: '' }],
    ['bad date', { id: 'a', created_utc: 'soon' }],
    ['not an object', 5],
  ])('returns undefined for %s', (_name, raw) => {
    expect(parsePost(raw)).toBeUndefined();
  });

  it.each([
    ['is_gallery', { is_gallery: true }, true],
    ['post_hint image', { post_hint: 'image' }, true],
    ['image url', { url: 'https://i.redd.it/a.png' }, true],
    ['plain', { post_hint: 'link' }, false],
  ])('expectsMedia for %s', (_name, extra, expected) => {
    expect(parsePost({ id: 'a', created_utc: 1, ...extra })?.expectsMedia).toBe(expected);
  });

  it('reads removedBy and videoUrl', () => {
    const post = parsePost({
      id: 'a',
      created_utc: 1,
      removed_by_category: 'moderator',
      media: { reddit_video: { fallback_url: 'https://v.redd.it/x/DASH_720.mp4' } },
    });
    expect(post?.removedBy).toBe('moderator');
    expect(post?.videoUrl).toBe('https://v.redd.it/x/DASH_720.mp4');
  });
});

describe('parseComment', () => {
  it('parses a comment', () => {
    expect(
      parseComment({
        id: 'xyz',
        created_utc: '1700000001',
        body: 'Nice',
        author: 'bob',
        subreddit: 'pics',
        permalink: '/r/pics/comments/abc/t/xyz/',
        link_title: 'Thread',
        score: 2,
      }),
    ).toEqual({
      kind: 'comment',
      fullname: 't1_xyz',
      author: 'bob',
      subreddit: 'pics',
      createdUtc: 1_700_000_001,
      permalink: '/r/pics/comments/abc/t/xyz/',
      score: 2,
      body: 'Nice',
      linkTitle: 'Thread',
    });
  });

  it('builds a permalink from link_id and omits an empty linkTitle', () => {
    const comment = parseComment({
      id: 'xyz',
      created_utc: 1,
      subreddit: 'pics',
      link_id: 't3_abc',
    });
    expect(comment?.permalink).toBe('/r/pics/comments/abc/_/xyz/');
    expect(comment).not.toHaveProperty('linkTitle');
  });

  it('returns undefined without an id', () => {
    expect(parseComment({ created_utc: 1 })).toBeUndefined();
  });
});

describe('parsePage', () => {
  it('keeps order and drops unusable items', () => {
    const items = parsePage('post', {
      service: 'PullPush',
      data: [{ id: 'b', created_utc: 2 }, { title: 'no id' }, { id: 'a', created_utc: 1 }],
    });
    expect(items.map((item) => item.fullname)).toEqual(['t3_b', 't3_a']);
  });

  it('parses comments', () => {
    const items = parsePage('comment', { service: 'x', data: [{ id: 'c', created_utc: 1 }] });
    expect(items[0]?.kind).toBe('comment');
  });
});

describe('fetchArchivePage', () => {
  const raw = (id: string, created: number): Record<string, unknown> => ({
    id,
    created_utc: created,
    title: 'T',
  });
  const arcticUrl = arctic?.buildUrl('post', 'bob') ?? '';
  const pullUrl = pullpush?.buildUrl('post', 'bob') ?? '';

  it('uses the first service when it answers', async () => {
    const request = vi.fn<JsonRequest>(async () => ({ data: [raw('a', 5)] }));
    const page = await fetchArchivePage('post', 'bob', undefined, undefined, request);
    expect(page.service).toBe('Arctic Shift');
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith(arcticUrl);
  });

  it('falls back when the first service throws', async () => {
    const request = vi.fn<JsonRequest>(async (url) => {
      if (url === arcticUrl) throw new Error('down');
      return { data: [raw('a', 5)] };
    });
    const page = await fetchArchivePage('post', 'bob', undefined, undefined, request);
    expect(page.service).toBe('PullPush');
    expect(request).toHaveBeenCalledWith(pullUrl);
  });

  it.each([
    ['an error body', { error: 'Response Timeout' }],
    ['a body without data', {}],
    ['a non-object body', 'oops'],
  ])('counts %s as a failure', async (_name, body) => {
    const request = vi.fn<JsonRequest>(async (url) =>
      url === arcticUrl ? body : { data: [raw('a', 5)] },
    );
    const page = await fetchArchivePage('post', 'bob', undefined, undefined, request);
    expect(page.service).toBe('PullPush');
  });

  it('tries the next service when the newest page is empty', async () => {
    const request = vi.fn<JsonRequest>(async (url) => ({
      data: url === arcticUrl ? [] : [raw('a', 5)],
    }));
    const page = await fetchArchivePage('post', 'bob', undefined, undefined, request);
    expect(page.service).toBe('PullPush');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('returns an empty page when both newest pages are empty', async () => {
    const request = vi.fn<JsonRequest>(async () => ({ data: [] }));
    const page = await fetchArchivePage('post', 'bob', undefined, undefined, request);
    expect(page).toEqual({ service: 'Arctic Shift', data: [] });
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('returns an empty older page immediately', async () => {
    const request = vi.fn<JsonRequest>(async () => ({ data: [] }));
    const page = await fetchArchivePage('post', 'bob', 100, undefined, request);
    expect(page.data).toEqual([]);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith(arctic?.buildUrl('post', 'bob', 100));
  });

  it('tries the preferred service first', async () => {
    const request = vi.fn<JsonRequest>(async () => ({ data: [raw('a', 5)] }));
    const page = await fetchArchivePage('post', 'bob', 100, 'PullPush', request);
    expect(page.service).toBe('PullPush');
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith(pullpush?.buildUrl('post', 'bob', 100));
  });

  it('throws when every service fails', async () => {
    const request = vi.fn<JsonRequest>(async () => {
      throw new Error('down');
    });
    await expect(fetchArchivePage('post', 'bob', undefined, undefined, request)).rejects.toThrow(
      'No archive could list posts of bob',
    );
  });

  it('trims items to the kept fields and drops non-objects', async () => {
    const request = vi.fn<JsonRequest>(async () => ({
      data: [{ ...raw('a', 5), extra: 'x', selftext: null, author: 'bob' }, 'junk', null],
    }));
    const page = await fetchArchivePage('post', 'bob', undefined, undefined, request);
    expect(page.data).toEqual([{ id: 'a', created_utc: 5, title: 'T', author: 'bob' }]);
  });

  it('trims comments with the comment field list', async () => {
    const request = vi.fn<JsonRequest>(async () => ({
      data: [{ id: 'c', created_utc: 1, body: 'b', title: 'ignored', link_title: 'L' }],
    }));
    const page = await fetchArchivePage('comment', 'bob', undefined, undefined, request);
    expect(page.data).toEqual([{ id: 'c', created_utc: 1, body: 'b', link_title: 'L' }]);
  });
});

describe('fetchArchivePage PullPush retry', () => {
  it('asks PullPush again for a smaller page when its full page times out', async () => {
    const request = vi.fn(async (url: string) => {
      if (url.includes('arctic-shift')) throw new Error('down');
      if (url.includes('size=100')) return { error: 'Response Timeout' };
      return { data: [{ id: 'abc', created_utc: 1 }] };
    });
    const page = await fetchArchivePage('comment', 'someone', undefined, undefined, request);
    expect(page).toEqual({ service: 'PullPush', data: [{ id: 'abc', created_utc: 1 }] });
    expect(request.mock.calls.map(([url]) => new URL(url).searchParams.get('size'))).toEqual([
      null,
      '100',
      '25',
    ]);
  });
});
