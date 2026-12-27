import { gmStore, resetGm } from '@userscripts/lib/testing/gm-stub';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OTHER_SHA, resetPage, setPath, SHA, settle, stubFetch } from './helpers';

const STAT_ID = 'noise-free-diffstat';
const CACHE_KEY = 'noise-free-diffstat-cache';
const BASE = '/o/r/pull/12';
const LONG = 'Code changes: +2 \u22121 \u00b7 All changes:';

const load = () => import('../pr-stat');
const stat = () => document.getElementById(STAT_ID);
const cached = () => JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}')[BASE];

function classicPage(sha: string = SHA, extra = ''): void {
  document.body.innerHTML =
    `<span class="diffstat" id="diffstat"><span class="color-fg-success">+21</span>` +
    `<span class="color-fg-danger">\u221217</span></span>` +
    `<a href="${BASE}/files">Files</a><span id="commits_tab_counter">4</span>` +
    (sha ? `<input name="head_sha" value="${sha}">` : '') +
    extra;
}

function reactPage(sha: string = SHA): void {
  document.body.innerHTML =
    `<div class="diffStat__P-CCgP"><span class="f6 fgColor-success text-bold">+21</span>` +
    `<span class="f6 fgColor-danger text-bold">-17</span>` +
    `<span class="sr-only">Lines changed: 21 additions &amp; 17 deletions</span></div>` +
    `<a href="${BASE}/changes">Files changed</a><a href="${BASE}/commits">Commits 4</a>` +
    `<script type="application/json" data-target="react-app.embeddedData">` +
    `{"payload":{"x":{"headSha":"${sha}"}}}</script>`;
}

/** A second visit: new module instance, fresh DOM, same localStorage. */
async function revisit(render: () => void) {
  vi.resetModules();
  render();
  const fetchMock = stubFetch();
  await (await load()).ensureCodeStat();
  return fetchMock;
}

beforeEach(() => {
  resetGm();
  vi.resetModules();
  resetPage(BASE);
  stubFetch();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ensureCodeStat', () => {
  it('prepends the code totals to the classic diffstat and caches them', async () => {
    classicPage();
    const fetchMock = stubFetch();
    const { ensureCodeStat } = await load();
    await ensureCodeStat();

    expect(document.getElementById('diffstat')?.firstElementChild?.id).toBe(STAT_ID);
    expect(stat()?.textContent).toBe(LONG);
    expect(stat()?.title).toBe('Code: 1 files, +2 \u22121\nNoise: 1 files, +1 \u22121');
    expect(cached()).toMatchObject({ sha: SHA, totals: { code: { add: 2, del: 1, files: 1 } } });

    await ensureCodeStat();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(document.querySelectorAll(`#${STAT_ID}`)).toHaveLength(1);
  });

  it('finds the React stat and its embedded head SHA', async () => {
    reactPage();
    await (await load()).ensureCodeStat();
    expect(document.querySelector('[class*="diffStat"]')?.firstElementChild?.id).toBe(STAT_ID);
    expect(stat()?.textContent).toBe(LONG);
    expect(cached().sha).toBe(SHA);
  });

  it('finds an unmarked diffstat near the files tab', async () => {
    document.body.innerHTML =
      `<div><nav><a href="${BASE}/files">Files</a></nav>` +
      `<div id="counts"><span> +1,204 </span><span>\u22123</span></div></div>`;
    await (await load()).ensureCodeStat();
    expect(document.getElementById('counts')?.firstElementChild?.id).toBe(STAT_ID);
  });

  it.each([
    ['no diffstat', BASE, '<p>x</p>'],
    ['a tab with no counts near it', BASE, `<a href="${BASE}/files">Files</a>`],
    ['not a PR URL', '/o/r/pulls', '<span id="diffstat">+1</span>'],
  ])('does nothing with %s', async (_name, path, html) => {
    setPath(path);
    document.body.innerHTML = html;
    const fetchMock = stubFetch();
    await (await load()).ensureCodeStat();
    expect(stat()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows progress while counting', async () => {
    classicPage();
    const { ensureCodeStat } = await load();
    const pending = ensureCodeStat();
    expect(stat()?.textContent).toContain('\u2026');
    expect(stat()?.title).toBe('Counting non-noise lines\u2026');
    await pending;
  });

  it('shows a failed load', async () => {
    classicPage();
    stubFetch(() => new Response('', { status: 404 }));
    await (await load()).ensureCodeStat();
    expect(stat()?.textContent).toBe('Code changes: ? \u00b7 All changes:');
    expect(stat()?.title).toBe('Failed to load diff: HTTP 404');
    expect(cached()).toBeUndefined();
  });

  it('renders from the cache for the same head SHA', async () => {
    classicPage();
    await (await load()).ensureCodeStat();
    const fetchMock = await revisit(() => classicPage());
    expect(fetchMock).not.toHaveBeenCalled();
    expect(stat()?.textContent).toBe(LONG);
  });

  it('refetches when the head SHA changed', async () => {
    classicPage();
    await (await load()).ensureCodeStat();
    const fetchMock = await revisit(() => classicPage(OTHER_SHA));
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(cached().sha).toBe(OTHER_SHA);
  });

  it('refetches when the noise globs changed', async () => {
    classicPage();
    await (await load()).ensureCodeStat();
    vi.resetModules();
    gmStore.set('noiseGlobs', ['src/**']);
    gmStore.set('noiseGlobsDefaults', []);
    await (await import('../noise')).loadNoiseGlobs();
    classicPage();
    const fetchMock = stubFetch();
    await (await load()).ensureCodeStat();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it.each(['nope', JSON.stringify({ [BASE]: { patterns: 1 } })])(
    'refetches when the cache holds %j',
    async (stored) => {
      localStorage.setItem(CACHE_KEY, stored);
      const fetchMock = await revisit(() => classicPage());
      expect(fetchMock).toHaveBeenCalledOnce();
    },
  );

  it.each([
    ['the same native stat', '4', 0],
    ['another commit count', '5', 1],
  ])('without a head SHA, checks freshness by %s', async (_name, commits, fetches) => {
    classicPage('');
    await (await load()).ensureCodeStat();
    expect(cached().sha).toBeUndefined();
    const fetchMock = await revisit(() => {
      classicPage('');
      document.getElementById('commits_tab_counter')!.textContent = commits;
    });
    expect(fetchMock).toHaveBeenCalledTimes(fetches);
  });

  it('adds a newly learned head SHA to the cache', async () => {
    classicPage('');
    await (await load()).ensureCodeStat();
    const fetchMock = await revisit(() => classicPage());
    expect(fetchMock).not.toHaveBeenCalled();
    expect(cached().sha).toBe(SHA);
  });

  it.each([
    ['current_oid', BASE, `<input name="current_oid" value="${SHA}">`],
    ['data-commit on the files tab', `${BASE}/files`, `<div data-commit="${SHA}"></div>`],
    [
      'comparison_end_oid on the files tab',
      `${BASE}/files`,
      `<input name="comparison_end_oid" value="${SHA}">`,
    ],
    [
      'the last linked commit',
      BASE,
      `<a href="${BASE}/commits/${OTHER_SHA}">a</a><a href="${BASE}/commits/${SHA}">b</a>`,
    ],
  ])('reads the head SHA from %s', async (_name, path, html) => {
    setPath(path);
    classicPage('', html);
    await (await load()).ensureCodeStat();
    expect(cached().sha).toBe(SHA);
  });

  it('ignores data-commit off the files tab', async () => {
    classicPage('', `<div data-commit="${SHA}"></div>`);
    await (await load()).ensureCodeStat();
    expect(cached().sha).toBeUndefined();
  });

  it('moves the stat when GitHub replaces the diffstat', async () => {
    classicPage();
    const { ensureCodeStat } = await load();
    await ensureCodeStat();
    const old = stat()!;
    document.getElementById('diffstat')!.id = 'old';
    document.body.insertAdjacentHTML('afterbegin', '<span id="diffstat">+1</span>');
    await ensureCodeStat();
    expect(old.isConnected).toBe(false);
    expect(document.getElementById('diffstat')?.firstElementChild?.id).toBe(STAT_ID);
  });

  it.each([200, 500])('ignores a late %i response after the PR changed', async (status) => {
    classicPage();
    let release!: (response: Response) => void;
    const slow = new Promise<Response>((resolve) => {
      release = resolve;
    });
    // The JSON changes route is unavailable here, so only `.diff` requests are queued.
    const fetchMock = vi.fn().mockReturnValueOnce(slow);
    vi.stubGlobal('fetch', (url: string) =>
      url.endsWith('/changes')
        ? Promise.resolve(new Response('', { status: 404 }))
        : fetchMock(url),
    );
    const { ensureCodeStat } = await load();
    const first = ensureCodeStat();

    classicPage(OTHER_SHA);
    fetchMock.mockResolvedValueOnce(new Response(''));
    await ensureCodeStat();
    release(new Response('diff --git a/x b/x\n@@ -0 +1 @@\n+x\n', { status }));
    await first;
    await settle();
    expect(stat()?.textContent).toBe('Code changes: +0 \u22120 \u00b7 All changes:');
  });
});

describe('fitStat', () => {
  const box = (left: number, right: number) => ({ left, right, top: 0, bottom: 20 }) as DOMRect;

  it.each([
    ['nothing overlaps', [] as string[], LONG],
    ['the long label overlaps', ['Code changes'], 'Code: +2 \u22121 \u00b7 All:'],
    ['both word labels overlap', ['Code'], '+2 \u22121 /'],
    ['every label overlaps', ['Code', '+'], '+2 \u22121 /'],
  ])('when %s', async (_name, overlapping, expected) => {
    classicPage();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this.id !== STAT_ID) return box(100, 200);
      const hit = overlapping.some((start) => this.textContent?.startsWith(start));
      return hit ? box(50, 150) : box(0, 100);
    });
    await (await load()).ensureCodeStat();
    expect(stat()?.textContent).toBe(expected);
  });

  it('does nothing without a stat', async () => {
    classicPage();
    const { fitStat } = await load();
    expect(() => fitStat()).not.toThrow();
    expect(stat()).toBeNull();
  });
});
