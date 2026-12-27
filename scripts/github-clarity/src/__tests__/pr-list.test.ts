import { resetGm } from '@userscripts/lib/testing/gm-stub';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetPage, setPath, SHA, settle, stubFetch, stubIntersectionObserver } from './helpers';

// p-queue cannot be constructed under happy-dom.
vi.mock('p-queue', () => ({
  default: class {
    add<T>(task: () => Promise<T>) {
      return task();
    }
  },
}));

const CACHE_KEY = 'noise-free-diffstat-cache';
const TITLE = 'Code: 1 files, +2 \u22121\nNoise: 1 files, +1 \u22121';

async function load() {
  const list = await import('../pr-list');
  const { settings } = await import('../settings');
  return { ...list, settings };
}

const classicRow = (number: number, sha: string = SHA, column = true): string =>
  `<div class="js-issue-row"><div class="d-flex">` +
  `<a class="js-navigation-open" href="/o/r/pull/${number}">t</a>` +
  (column
    ? `<div class="col-3 text-right"><span id="comments-${number}">` +
      `<a aria-label="3 comments"><svg class="octicon octicon-comment"></svg>3</a></span></div>`
    : '') +
  `</div>${sha ? `<input name="oid" value="${sha}">` : ''}</div>`;

const reactRow = (number: number, comments = true): string =>
  `<li class="listItem__X41oTe"><div class="container__mDVuhO">` +
  `<h4><a href="/o/r/pull/${number}">title</a></h4></div><div class="container__1MF1B1">` +
  `${comments ? '<div class="metadata__lB1fsH">\u{1F4AC} 7</div>' : ''}</div></li>`;

const reactList = (rows: string, compact = false): string =>
  `<ul class="ul__5 withMetadata__k" data-listview-component="items-list"` +
  `${compact ? ' data-density="compact"' : ''}>${rows}</ul>`;

const embedded = (...numbers: number[]): string =>
  `<script type="application/json" data-target="react-app.embeddedData">${JSON.stringify(
    numbers.map((number) => ({ number, headSha: SHA, repoNameWithOwner: 'o/r' })),
  )}</script>`;

const rows = () => [...document.querySelectorAll<HTMLElement>('.js-issue-row, li')];
const stats = () => [...document.querySelectorAll<HTMLElement>('.noise-free-list-diffstat')];
const rendered = (count: number) =>
  vi.waitFor(() => {
    expect(document.querySelectorAll('.noise-free-list-grid')).toHaveLength(count);
  });

beforeEach(() => {
  resetGm();
  vi.resetModules();
  resetPage('/o/r/pulls');
  stubFetch();
  stubIntersectionObserver();
});

describe('rowBase and listRows', () => {
  it.each([
    ['classic', classicRow(12)],
    ['React', reactList(reactRow(12))],
  ])('read a %s row', async (_name, html) => {
    document.body.innerHTML = html;
    const { listRows, rowBase } = await load();
    expect(listRows().map(rowBase)).toEqual(['/o/r/pull/12']);
  });

  it.each([
    ['no links', '<li class="listItem__a">x</li>'],
    ['an issue link', '<li class="listItem__a"><a href="/o/r/issues/1">i</a></li>'],
    ['a checks link', '<li class="listItem__a"><a href="/o/r/pull/12/checks">c</a></li>'],
    ['a link without a number', '<div class="js-issue-row"><a href="/o/r/pull/">c</a></div>'],
  ])('ignore a row with %s', async (_name, html) => {
    document.body.innerHTML = html;
    const { listRows, rowBase } = await load();
    expect(listRows()).toEqual([]);
    expect(rowBase(document.body.firstElementChild!)).toBe('');
  });
});

describe('ensureListStats', () => {
  it('wraps the stat and comment count in a classic row', async () => {
    document.body.innerHTML = classicRow(12);
    (await load()).ensureListStats();
    await rendered(1);

    const column = document.querySelector('.text-right[class*="col-"]')!;
    const wrap = column.querySelector(':scope > .noise-free-list-wrap')!;
    expect(column.classList.contains('noise-free-list-right')).toBe(true);
    expect([...wrap.children]).toEqual([
      stats()[0],
      wrap.querySelector('.noise-free-comment-slot'),
    ]);
    expect(wrap.querySelector('.noise-free-comment-slot > #comments-12')).not.toBeNull();
    expect(stats()[0]?.classList.contains('noise-free-list-react')).toBe(false);
  });

  it('appends to the row itself when there is no right column', async () => {
    document.body.innerHTML = classicRow(12, SHA, false);
    (await load()).ensureListStats();
    await rendered(1);
    const wrap = document.querySelector('.d-flex > .noise-free-list-wrap')!;
    expect([...wrap.classList]).toEqual(expect.arrayContaining(['pt-2', 'pr-3']));
  });

  it('leaves the comment slot empty when a classic row has no comments', async () => {
    document.body.innerHTML = classicRow(12);
    document.getElementById('comments-12')?.remove();
    (await load()).ensureListStats();
    await rendered(1);
    expect(document.querySelector('.noise-free-comment-slot')?.childElementCount).toBe(0);
  });

  it('puts React stats in the last cell, with or without comments', async () => {
    document.body.innerHTML = reactList(reactRow(1) + reactRow(2, false));
    (await load()).ensureListStats();
    await rendered(2);
    for (const [index, row] of rows().entries()) {
      const stat = stats()[index]!;
      expect(stat.parentElement).toBe(row.lastElementChild);
      expect(row.lastElementChild?.firstElementChild).toBe(stat);
      expect(stat.classList.contains('noise-free-list-react')).toBe(true);
    }
    expect(stats()[0]?.nextElementSibling?.className).toBe('metadata__lB1fsH');
  });

  it('renders all changes, code changes and five squares', async () => {
    document.body.innerHTML = classicRow(12);
    (await load()).ensureListStats();
    await rendered(1);
    const grid = document.querySelector('.noise-free-list-grid')!;
    const counts = [...grid.querySelectorAll('[class*="fgColor"]')].map((e) => e.textContent);
    expect(counts).toEqual(['+3', '\u22122', '+2', '\u22121']);
    expect([...grid.querySelectorAll('svg')].map((svg) => svg.parentElement?.title)).toEqual([
      'All changes',
      'Code changes',
    ]);
    expect(grid.querySelectorAll('.noise-free-square')).toHaveLength(5);
    expect(grid.querySelectorAll('.noise-free-square-add')).toHaveLength(2);
    expect(stats()[0]?.title).toBe(TITLE);
  });

  it('does not add a second stat on the next call', async () => {
    const fetchMock = stubFetch();
    document.body.innerHTML = classicRow(12);
    const { ensureListStats } = await load();
    ensureListStats();
    await rendered(1);
    ensureListStats();
    expect(stats()).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  // Workflow runs use the same list markup, and each run links to its PR.
  it.each(['/o/r/actions', '/o/r/actions/workflows/ci.yml', '/o/r/issues'])(
    'adds nothing on %s',
    async (path) => {
      const fetchMock = stubFetch();
      setPath(path);
      document.body.innerHTML = `<ul><li class="listItem__X41oTe"><div><a href="/o/r/pull/12">#12</a></div><div class="container__1MF1B1"></div></li></ul>`;
      const { ensureListStats } = await load();
      ensureListStats();
      await settle();
      expect(stats()).toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('adds nothing when list stats are off', async () => {
    const fetchMock = stubFetch();
    document.body.innerHTML = classicRow(12);
    const { ensureListStats, settings } = await load();
    settings.listStats = false;
    ensureListStats();
    expect(stats()).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [false, 0],
    [true, 1],
  ])('in compact view with compactListStats %s adds %i', async (compact, count) => {
    const fetchMock = stubFetch();
    document.body.innerHTML = reactList(reactRow(1), true);
    const { ensureListStats, settings } = await load();
    settings.compactListStats = compact;
    ensureListStats();
    await settle();
    expect(stats()).toHaveLength(count);
    expect(fetchMock).toHaveBeenCalledTimes(count);
  });

  it('clears a stat when the list turns compact and compact stats are off', async () => {
    document.body.innerHTML = reactList(reactRow(1));
    const { ensureListStats, settings } = await load();
    settings.compactListStats = false;
    ensureListStats();
    await rendered(1);
    document.querySelector('ul')?.setAttribute('data-density', 'compact');
    ensureListStats();
    expect(stats()).toEqual([]);
    expect(rows()[0]?.dataset.noiseStat).toBeUndefined();
  });

  it('waits until a row is near the viewport', async () => {
    let notify!: (entries: unknown[]) => void;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: unknown[]) => void) {
          notify = callback;
        }
        observe(): void {}
        unobserve(): void {}
      },
    );
    const fetchMock = stubFetch();
    document.body.innerHTML = classicRow(12);
    (await load()).ensureListStats();
    notify([{ isIntersecting: false, target: rows()[0] }]);
    expect(fetchMock).not.toHaveBeenCalled();
    notify([{ isIntersecting: true, target: rows()[0] }]);
    await rendered(1);
  });

  it('gives a reused row a new stat for its new PR', async () => {
    const fetchMock = stubFetch();
    document.body.innerHTML = reactList(reactRow(1));
    const { ensureListStats } = await load();
    ensureListStats();
    await rendered(1);
    const old = stats()[0];
    document.querySelector('h4 a')?.setAttribute('href', '/o/r/pull/2');
    ensureListStats();
    await rendered(1);
    expect(stats()).toHaveLength(1);
    expect(stats()[0]).not.toBe(old);
    expect(rows()[0]?.dataset.noiseStat).toBe('/o/r/pull/2');
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/o/r/pull/1.diff',
      '/o/r/pull/2.diff',
    ]);
  });

  it('shows a failed load', async () => {
    stubFetch(() => new Response('', { status: 500 }));
    document.body.innerHTML = classicRow(12);
    (await load()).ensureListStats();
    await vi.waitFor(() => expect(stats()[0]?.textContent).toBe('?'));
    expect(stats()[0]?.title).toBe('Failed to load diff: HTTP 500');
  });
});

describe('head SHA caching', () => {
  const cache = () => JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}');

  async function visit(html: string) {
    vi.resetModules();
    document.body.innerHTML = html;
    const fetchMock = stubFetch();
    const { listRows, rowTotals } = await load();
    await rowTotals(listRows()[0]!);
    return fetchMock;
  }

  it.each([
    ['a classic oid input', classicRow(12)],
    ['a commit URL in the row', classicRow(12, '').replace('<a ', `<a data-u="/commit/${SHA}" `)],
    ['React embedded data', embedded(12) + reactList(reactRow(12))],
  ])('reuses totals cached under %s', async (_name, html) => {
    expect(await visit(html)).toHaveBeenCalledOnce();
    expect(cache()['/o/r/pull/12']).toMatchObject({ sha: SHA });
    expect(await visit(html)).not.toHaveBeenCalled();
  });

  it('caches nothing without a SHA', async () => {
    await visit(classicRow(12, ''));
    expect(cache()).toEqual({});
    expect(await visit(classicRow(12, ''))).toHaveBeenCalledOnce();
  });

  it('refetches for a new head SHA', async () => {
    await visit(classicRow(12));
    expect(await visit(classicRow(12, 'b'.repeat(40)))).toHaveBeenCalledOnce();
  });

  it('fetches once per row', async () => {
    document.body.innerHTML = classicRow(12, '');
    const fetchMock = stubFetch();
    const { rowTotals } = await load();
    const row = rows()[0]!;
    const [first, second] = await Promise.all([rowTotals(row), rowTotals(row)]);
    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

describe('removeListStats', () => {
  it('restores a classic row', async () => {
    document.body.innerHTML = classicRow(12);
    const before = document.querySelector('.text-right')!.innerHTML;
    const { ensureListStats, removeListStats } = await load();
    ensureListStats();
    await rendered(1);
    removeListStats();
    const column = document.querySelector('.text-right')!;
    expect(column.innerHTML).toBe(before);
    expect(column.classList.contains('noise-free-list-right')).toBe(false);
    expect(document.querySelector('.noise-free-list-wrap')).toBeNull();
    expect(document.querySelector('[data-noise-stat]')).toBeNull();
  });

  it('restores a React row', async () => {
    document.body.innerHTML = reactList(reactRow(1) + reactRow(2, false));
    const { ensureListStats, removeListStats } = await load();
    ensureListStats();
    await rendered(2);
    removeListStats();
    expect(stats()).toEqual([]);
    expect(document.querySelector('[data-noise-stat]')).toBeNull();
    expect(document.querySelector('.metadata__lB1fsH')).not.toBeNull();
  });
});

describe('styles', () => {
  it('toggles the small size class with the setting', async () => {
    const { applyListFontSize, settings } = await load();
    const small = () => document.documentElement.classList.contains('noise-free-list-small');
    settings.listFontSize = 'small';
    applyListFontSize();
    expect(small()).toBe(true);
    settings.listFontSize = 'normal';
    applyListFontSize();
    expect(small()).toBe(false);
  });

  it.each(["[data-density='compact']", ':has(> .noise-free-list-react)'])(
    'styles %s',
    async (selector) => {
      expect((await load()).LIST_CSS).toContain(selector);
    },
  );
});
