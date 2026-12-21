import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArchivePage, ItemKind } from '../archive';
import { FEED_WAIT_MS, MAX_FAILURES, RENDER_BATCH_SIZE, RETRY_DELAY_MS } from '../config';
import type { ImageProbe } from '../media';
import type { ProfileTab } from '../page';
import { Rehydrator, type PageLoader } from '../rehydrator';
import type { Settings } from '../settings';

const BASE = 1_700_000_000;
const SERVICE = 'Arctic Shift';

const defaultSettings: Settings = {
  posts: true,
  comments: true,
  cache: true,
  hideBrokenMedia: false,
};

const raw = (id: string, created: number, extra: Record<string, unknown> = {}) => ({
  id,
  created_utc: created,
  title: `Title ${id}`,
  subreddit: 'pics',
  author: 'bob',
  permalink: `/r/pics/comments/${id}/t/`,
  ...extra,
});

const page = (data: Array<Record<string, unknown>>, service = SERVICE): ArchivePage => ({
  service,
  data,
});

const iso = (epoch: number): string => new Date(epoch * 1000).toISOString();

/** Let promise callbacks (loadPage, probes) run. */
const flush = async (): Promise<void> => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

interface Harness {
  readonly rehydrator: Rehydrator;
  readonly loadPage: ReturnType<typeof vi.fn<PageLoader>>;
  readonly requestReconcile: ReturnType<typeof vi.fn<() => void>>;
  readonly probe: ReturnType<typeof vi.fn<ImageProbe>>;
  clock: { now: number };
  settle(rounds?: number): Promise<void>;
}

/** Pages are served per kind in order; once they run out the archive is empty. */
const setup = (
  pages: Partial<Record<ItemKind, ArchivePage[]>>,
  options: {
    settings?: Partial<Settings>;
    tab?: ProfileTab;
    probe?: ImageProbe;
    loadPage?: PageLoader;
  } = {},
): Harness => {
  const queues = { post: [...(pages.post ?? [])], comment: [...(pages.comment ?? [])] };
  const loadPage = vi.fn<PageLoader>(
    options.loadPage ?? (async (kind) => queues[kind].shift() ?? page([])),
  );
  const requestReconcile = vi.fn<() => void>();
  const probe = vi.fn<ImageProbe>(options.probe ?? (async () => true));
  const clock = { now: 1_000_000 };
  const rehydrator = new Rehydrator(
    { username: 'bob', tab: options.tab ?? 'posts' },
    { ...defaultSettings, ...options.settings },
    { loadPage, probe, requestReconcile, now: () => clock.now },
  );
  return {
    rehydrator,
    loadPage,
    requestReconcile,
    probe,
    clock,
    async settle(rounds = 8) {
      for (let i = 0; i < rounds; i += 1) {
        rehydrator.reconcile();
        await flush();
      }
    },
  };
};

const mountFeed = (inner = ''): HTMLElement => {
  document.body.innerHTML = `<main><shreddit-feed>${inner}</shreddit-feed></main>`;
  const feed = document.querySelector<HTMLElement>('shreddit-feed');
  if (!feed) throw new Error('no feed');
  return feed;
};

const nativePost = (id: string, created: number): string =>
  `<shreddit-post id="t3_${id}" created-timestamp="${iso(created)}"></shreddit-post>`;

const items = (root: ParentNode = document): HTMLElement[] => [
  ...root.querySelectorAll<HTMLElement>('[data-rpr="item"]'),
];
const ids = (root: ParentNode = document): Array<string | null> =>
  items(root).map((item) => item.getAttribute('data-rpr-id'));
const status = (): string | undefined =>
  document.querySelector('[data-rpr="status"]')?.textContent ?? undefined;

beforeEach(() => {
  document.body.innerHTML = '';
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Rehydrator', () => {
  it('renders a hidden profile in batches, newest first', async () => {
    mountFeed();
    const data = Array.from({ length: 30 }, (_, i) => raw(`p${i}`, BASE + 1000 - i));
    const h = setup({ post: [page(data)] });

    h.rehydrator.reconcile();
    await flush();
    h.rehydrator.reconcile();
    await flush();
    h.rehydrator.reconcile();
    expect(items()).toHaveLength(RENDER_BATCH_SIZE);
    expect(ids()).toEqual(Array.from({ length: RENDER_BATCH_SIZE }, (_, i) => `t3_p${i}`));
    expect(status()).toBe('Loading archived items…');

    await h.settle();
    expect(ids()).toEqual(Array.from({ length: 30 }, (_, i) => `t3_p${i}`));
    expect(status()).toBe('No more archived items.');
  });

  it('renders the status element last', async () => {
    const feed = mountFeed();
    const h = setup({ post: [page([raw('a', BASE)])] });
    await h.settle();
    expect(feed.lastElementChild?.getAttribute('data-rpr')).toBe('status');
  });

  it('never renders an item Reddit already shows', async () => {
    mountFeed(nativePost('dup', BASE + 50));
    const h = setup({ post: [page([raw('dup', BASE + 50), raw('other', BASE + 40)])] });
    await h.settle();
    expect(ids()).toEqual(['t3_other']);
  });

  it('interleaves older archived items among Reddit’s own by date', async () => {
    const feed = mountFeed(nativePost('n10', BASE + 10) + nativePost('n5', BASE + 5));
    const h = setup({ post: [page([raw('a8', BASE + 8), raw('a3', BASE + 3)])] });
    await h.settle();
    expect(
      [...feed.children].map(
        (child) => child.id || child.getAttribute('data-rpr-id') || child.getAttribute('data-rpr'),
      ),
    ).toEqual(['t3_n10', 't3_a8', 't3_n5', 't3_a3', 'status']);
  });

  it('holds items older than every native while Reddit can load more', async () => {
    const loader =
      '<faceplate-partial src="/svc/shreddit/profiles/profile_overview-more-posts/new/"></faceplate-partial>';
    mountFeed(nativePost('n10', BASE + 10) + nativePost('n5', BASE + 5) + loader);
    const h = setup({ post: [page([raw('a3', BASE + 3)])] });
    await h.settle();
    expect(items()).toHaveLength(0);
    expect(h.loadPage).toHaveBeenCalledTimes(1);

    document.querySelector('faceplate-partial')?.remove();
    await h.settle();
    expect(ids()).toEqual(['t3_a3']);
  });

  it('removes a restored item once Reddit renders it natively', async () => {
    const feed = mountFeed();
    const h = setup({ post: [page([raw('a', BASE + 2), raw('b', BASE + 1)])] });
    await h.settle();
    expect(ids()).toEqual(['t3_a', 't3_b']);

    feed.insertAdjacentHTML('afterbegin', nativePost('a', BASE + 2));
    await h.settle();
    expect(ids()).toEqual(['t3_b']);
  });

  describe('broken media', () => {
    const imagePost = raw('img', BASE + 5, { post_hint: 'image', url: 'https://i.redd.it/a.png' });
    const textPost = raw('txt', BASE + 4);

    it('skips image posts whose images are gone when hideBrokenMedia is on', async () => {
      mountFeed();
      const h = setup(
        { post: [page([imagePost, textPost])] },
        { settings: { hideBrokenMedia: true }, probe: async () => false },
      );
      await h.settle();
      expect(ids()).toEqual(['t3_txt']);
      expect(h.probe).toHaveBeenCalledWith('https://i.redd.it/a.png');
    });

    it('renders them with a notice when hideBrokenMedia is off', async () => {
      mountFeed();
      const h = setup({ post: [page([imagePost, textPost])] }, { probe: async () => false });
      await h.settle();
      expect(ids()).toEqual(['t3_img', 't3_txt']);
      expect(items()[0]?.querySelector('.rpr-notice')).not.toBeNull();
    });

    it('renders live images', async () => {
      mountFeed();
      const h = setup({ post: [page([imagePost])] });
      await h.settle();
      expect(items()[0]?.querySelector('img')?.getAttribute('src')).toBe('https://i.redd.it/a.png');
    });
  });

  describe('settings', () => {
    const requestedKinds = (h: Harness): string[] =>
      h.loadPage.mock.calls.map(([kind]) => kind).sort();

    it.each<[ProfileTab, Partial<Settings>, string[]]>([
      ['posts', {}, ['post']],
      ['posts', { comments: false }, ['post']],
      ['comments', {}, ['comment']],
      ['overview', {}, ['comment', 'post']],
      ['overview', { comments: false }, ['post']],
      ['overview', { posts: false }, ['comment']],
    ])('on %s with %j requests %j', async (tab, settings, expected) => {
      mountFeed();
      const h = setup({}, { tab, settings });
      await h.settle();
      expect(requestedKinds(h)).toEqual(expected);
    });

    it('does nothing when both kinds are off', async () => {
      mountFeed();
      const h = setup({}, { tab: 'overview', settings: { posts: false, comments: false } });
      await h.settle();
      expect(h.loadPage).not.toHaveBeenCalled();
      expect(document.querySelector('[data-rpr]')).toBeNull();
    });

    it('merges posts and comments newest first on the overview', async () => {
      mountFeed();
      const h = setup(
        {
          post: [page([raw('p1', BASE + 30), raw('p2', BASE + 10)])],
          comment: [page([raw('c1', BASE + 20, { body: 'hi' })])],
        },
        { tab: 'overview' },
      );
      await h.settle();
      expect(ids()).toEqual(['t3_p1', 't1_c1', 't3_p2']);
    });
  });

  it('pages with before and the preferred service, and ends on an empty page', async () => {
    mountFeed();
    const first = page([raw('a', BASE + 9), raw('b', BASE + 8), raw('c', BASE + 7)], 'PullPush');
    const h = setup({ post: [first] });
    await h.settle();
    expect(h.loadPage.mock.calls).toEqual([
      ['post', 'bob', undefined, undefined],
      ['post', 'bob', BASE + 7, 'PullPush'],
    ]);
    expect(ids()).toEqual(['t3_a', 't3_b', 't3_c']);
    expect(status()).toBe('No more archived items.');
    const calls = h.loadPage.mock.calls.length;
    await h.settle();
    expect(h.loadPage).toHaveBeenCalledTimes(calls);
  });

  it('does not repeat items that overlap between pages', async () => {
    mountFeed();
    const h = setup({
      post: [
        page([raw('a', BASE + 9), raw('b', BASE + 8)]),
        page([raw('b', BASE + 8), raw('c', BASE + 7)]),
      ],
    });
    await h.settle();
    expect(ids()).toEqual(['t3_a', 't3_b', 't3_c']);
  });

  it('says so when the archives have nothing', async () => {
    mountFeed();
    const h = setup({});
    await h.settle();
    expect(items()).toHaveLength(0);
    expect(status()).toBe('The archives have nothing more for this profile.');
  });

  describe('failures', () => {
    it('does not throw, and retries only after the delay', async () => {
      vi.useFakeTimers();
      mountFeed();
      const h = setup({}, { loadPage: async () => Promise.reject(new Error('down')) });
      expect(() => h.rehydrator.reconcile()).not.toThrow();
      await flush();
      expect(h.loadPage).toHaveBeenCalledTimes(1);
      expect(h.requestReconcile).toHaveBeenCalled();

      h.clock.now += RETRY_DELAY_MS - 1;
      h.rehydrator.reconcile();
      await flush();
      expect(h.loadPage).toHaveBeenCalledTimes(1);

      h.clock.now += 1;
      h.rehydrator.reconcile();
      await flush();
      expect(h.loadPage).toHaveBeenCalledTimes(2);
    });

    it('schedules a reconcile for the retry', async () => {
      vi.useFakeTimers();
      mountFeed();
      const h = setup({}, { loadPage: async () => Promise.reject(new Error('down')) });
      h.rehydrator.reconcile();
      await flush();
      h.requestReconcile.mockClear();
      vi.advanceTimersByTime(RETRY_DELAY_MS);
      expect(h.requestReconcile).toHaveBeenCalledTimes(1);
    });

    it('gives up after repeated failures', async () => {
      vi.useFakeTimers();
      mountFeed();
      const h = setup({}, { loadPage: async () => Promise.reject(new Error('down')) });
      for (let i = 0; i < MAX_FAILURES + 2; i += 1) {
        h.rehydrator.reconcile();
        await flush();
        h.clock.now += RETRY_DELAY_MS * MAX_FAILURES;
      }
      expect(h.loadPage).toHaveBeenCalledTimes(MAX_FAILURES);
      expect(status()).toBe('The archives could not be reached. Reload the page to try again.');
    });
  });

  it('dispose removes rendered items and the status element', async () => {
    const feed = mountFeed(nativePost('n', BASE + 100));
    const h = setup({ post: [page([raw('a', BASE + 2), raw('b', BASE + 1)])] });
    await h.settle();
    expect(items()).toHaveLength(2);
    expect(status()).toBeDefined();

    h.rehydrator.dispose();
    expect(document.querySelector('[data-rpr]')).toBeNull();
    expect(feed.children).toHaveLength(1);

    const calls = h.loadPage.mock.calls.length;
    h.rehydrator.reconcile();
    expect(document.querySelector('[data-rpr]')).toBeNull();
    expect(h.loadPage).toHaveBeenCalledTimes(calls);
  });

  it('ignores a page that arrives after dispose', async () => {
    mountFeed();
    let resolve: (value: ArchivePage) => void = () => undefined;
    const h = setup({}, { loadPage: () => new Promise<ArchivePage>((done) => (resolve = done)) });
    h.rehydrator.reconcile();
    h.rehydrator.dispose();
    resolve(page([raw('a', BASE)]));
    await flush();
    h.rehydrator.reconcile();
    expect(document.querySelector('[data-rpr]')).toBeNull();
  });

  describe('without a feed', () => {
    it('waits for Reddit’s feed, then adds a container of its own', async () => {
      vi.useFakeTimers();
      document.body.innerHTML = '<main></main>';
      const h = setup({ post: [page([raw('a', BASE + 2), raw('b', BASE + 1)])] });

      await h.settle(3);
      expect(document.querySelector('[data-rpr]')).toBeNull();
      h.requestReconcile.mockClear();
      vi.advanceTimersByTime(FEED_WAIT_MS);
      expect(h.requestReconcile).toHaveBeenCalled();

      h.clock.now += FEED_WAIT_MS;
      await h.settle();
      const container = document.querySelector('main > [data-rpr="feed"]');
      expect(container).not.toBeNull();
      expect(ids(container ?? document)).toEqual(['t3_a', 't3_b']);
    });

    it('uses Reddit’s feed if it shows up during the wait', async () => {
      vi.useFakeTimers();
      document.body.innerHTML = '<main></main>';
      const h = setup({ post: [page([raw('a', BASE)])] });
      await h.settle(2);
      const feed = document.createElement('shreddit-feed');
      document.querySelector('main')?.append(feed);
      await h.settle();
      expect(document.querySelector('[data-rpr="feed"]')).toBeNull();
      expect(ids(feed)).toEqual(['t3_a']);
    });
  });
});

describe('Rehydrator and the empty-profile block', () => {
  const EMPTY = '<div id="empty-feed-content">u/bob likes to keep their posts hidden</div>';
  const emptyState = (): HTMLElement | null => document.querySelector('#empty-feed-content');

  it('hides the block once a restored item is shown, and brings it back on dispose', async () => {
    mountFeed(EMPTY);
    const h = setup({ post: [page([raw('a', BASE)])] });
    await h.settle();
    expect(ids()).toEqual(['t3_a']);
    expect(emptyState()?.style.display).toBe('none');

    h.rehydrator.dispose();
    expect(emptyState()?.style.display).toBe('');
  });

  it('leaves the block alone when the archives have nothing', async () => {
    mountFeed(EMPTY);
    const h = setup({});
    await h.settle();
    expect(items()).toHaveLength(0);
    expect(emptyState()?.style.display).toBe('');
  });

  it('leaves the block alone when every post is skipped for dead images', async () => {
    mountFeed(EMPTY);
    const h = setup(
      { post: [page([raw('a', BASE, { url: 'https://i.redd.it/a.png' })])] },
      { settings: { hideBrokenMedia: true }, probe: async () => false },
    );
    await h.settle();
    expect(items()).toHaveLength(0);
    expect(emptyState()?.style.display).toBe('');
  });

  it('puts restored items where the block is when Reddit rendered no feed', async () => {
    document.body.innerHTML = `<main><section>${EMPTY}</section><footer></footer></main>`;
    const h = setup({ post: [page([raw('a', BASE)])] });
    await h.settle();
    const own = document.querySelector('[data-rpr="feed"]');
    expect(own?.nextElementSibling).toBe(emptyState());
    expect(ids(own ?? undefined)).toEqual(['t3_a']);
    expect(emptyState()?.style.display).toBe('none');
  });
});
