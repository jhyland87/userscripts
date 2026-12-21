import { describe, expect, it, vi } from 'vitest';
import { decodeUrl, extractImages, findLiveImages, probeImage, type PostImage } from '../media';

const sizes = (base: string): Array<{ u: string; x: number; y: number }> =>
  [108, 216, 640, 1080, 1440].map((x) => ({
    u: `https://preview.redd.it/${base}.jpg?width=${x}&amp;s=sig${x}`,
    x,
    y: x,
  }));

const valid = (base: string): Record<string, unknown> => ({
  status: 'valid',
  e: 'Image',
  p: sizes(base),
  s: { u: `https://i.redd.it/${base}.jpg?x=1&amp;y=2`, x: 4000, y: 4000 },
});

describe('decodeUrl', () => {
  it.each([
    ['https://a.example/x?a=1&amp;b=2', 'https://a.example/x?a=1&b=2'],
    ['https://a.example/x', 'https://a.example/x'],
  ])('decodes %j', (input, expected) => {
    expect(decodeUrl(input)).toBe(expected);
  });
});

describe('extractImages', () => {
  it('orders a gallery by gallery_data, skips failed entries, decodes URLs', () => {
    const images = extractImages({
      media_metadata: {
        aaa: valid('aaa'),
        bbb: valid('bbb'),
        ccc: { status: 'failed' },
        ddd: valid('ddd'),
      },
      gallery_data: {
        items: [{ media_id: 'ddd' }, { media_id: 'ccc' }, { media_id: 'aaa' }, { media_id: 'bbb' }],
      },
    });
    expect(images).toEqual([
      {
        probeUrl: 'https://preview.redd.it/ddd.jpg?width=108&s=sig108',
        url: 'https://preview.redd.it/ddd.jpg?width=1080&s=sig1080',
      },
      {
        probeUrl: 'https://preview.redd.it/aaa.jpg?width=108&s=sig108',
        url: 'https://preview.redd.it/aaa.jpg?width=1080&s=sig1080',
      },
      {
        probeUrl: 'https://preview.redd.it/bbb.jpg?width=108&s=sig108',
        url: 'https://preview.redd.it/bbb.jpg?width=1080&s=sig1080',
      },
    ]);
  });

  it('falls back to media_metadata key order without gallery_data', () => {
    const images = extractImages({ media_metadata: { zzz: valid('zzz'), aaa: valid('aaa') } });
    expect(images.map((image) => image.url)).toEqual([
      'https://preview.redd.it/zzz.jpg?width=1080&s=sig1080',
      'https://preview.redd.it/aaa.jpg?width=1080&s=sig1080',
    ]);
  });

  it('uses the source when every size is wider than the limit', () => {
    const images = extractImages({
      media_metadata: {
        a: {
          status: 'valid',
          p: [{ u: 'https://x.example/small.jpg', x: 1200 }],
          s: { u: 'https://x.example/orig.jpg?a=1&amp;b=2', x: 3000 },
        },
      },
    });
    expect(images).toEqual([
      { probeUrl: 'https://x.example/small.jpg', url: 'https://x.example/orig.jpg?a=1&b=2' },
    ]);
  });

  it('reads preview.images[0] resolutions and source', () => {
    const images = extractImages({
      preview: {
        images: [
          {
            source: {
              url: 'https://preview.redd.it/src.jpg?s=1&amp;t=2',
              width: 3000,
              height: 2000,
            },
            resolutions: [
              { url: 'https://preview.redd.it/r640.jpg?s=1&amp;t=2', width: 640, height: 400 },
              { url: 'https://preview.redd.it/r108.jpg?s=1&amp;t=2', width: 108, height: 70 },
              { url: 'https://preview.redd.it/r1080.jpg?s=1&amp;t=2', width: 1080, height: 700 },
              { url: 'https://preview.redd.it/r1920.jpg?s=1&amp;t=2', width: 1920, height: 1200 },
            ],
          },
        ],
      },
    });
    expect(images).toEqual([
      {
        probeUrl: 'https://preview.redd.it/r108.jpg?s=1&t=2',
        url: 'https://preview.redd.it/r1080.jpg?s=1&t=2',
      },
    ]);
  });

  it('uses a direct image link', () => {
    expect(extractImages({ url: 'https://i.redd.it/abc.png' })).toEqual([
      { probeUrl: 'https://i.redd.it/abc.png', url: 'https://i.redd.it/abc.png' },
    ]);
  });

  it.each([
    ['text post', { selftext: 'hello', url: 'https://www.reddit.com/r/x/comments/1/t/' }],
    ['link post', { url: 'https://example.com/article' }],
    ['non-image extension', { url: 'https://example.com/clip.mp4' }],
    ['media object', { media: { reddit_video: {} }, url: 'https://i.redd.it/abc.png' }],
    ['empty gallery', { media_metadata: {}, gallery_data: { items: [] } }],
    ['not an object', 'nope'],
    ['null', null],
  ])('returns [] for a %s', (_name, raw) => {
    expect(extractImages(raw)).toEqual([]);
  });
});

describe('findLiveImages', () => {
  const images: PostImage[] = ['a', 'b', 'c'].map((name) => ({
    probeUrl: `https://x.example/${name}-small.jpg`,
    url: `https://x.example/${name}-big.jpg`,
  }));

  it('probes only each smallest size, once, and drops dead images', async () => {
    const probe = vi.fn(async (url: string) => !url.includes('b-'));
    const live = await findLiveImages(images, probe);
    expect(probe.mock.calls.map(([url]) => url)).toEqual(images.map((image) => image.probeUrl));
    expect(live).toEqual([images[0], images[2]]);
  });

  it('returns [] when every probe fails and for no images', async () => {
    expect(await findLiveImages(images, async () => false)).toEqual([]);
    expect(await findLiveImages([], vi.fn())).toEqual([]);
  });
});

describe('probeImage on Reddit hosts', () => {
  const url = 'https://preview.redd.it/abc.jpg?width=108&s=1';

  it.each([
    [200, true],
    [404, false],
    [403, false],
    [410, false],
    [429, true],
    [500, true],
  ])('status %i -> %s', async (status, expected) => {
    const requestStatus = vi.fn(async () => status);
    expect(await probeImage(url, requestStatus)).toBe(expected);
    expect(requestStatus).toHaveBeenCalledWith(url);
  });

  it('treats a failed status check as a live image', async () => {
    expect(
      await probeImage(url, async () => {
        throw new Error('Network error');
      }),
    ).toBe(true);
  });

  it.each(['https://i.redd.it/abc.png', 'https://external-preview.redd.it/x.jpg?s=1'])(
    'asks for the status of %s',
    async (target) => {
      const requestStatus = vi.fn(async () => 404);
      expect(await probeImage(target, requestStatus)).toBe(false);
    },
  );
});
