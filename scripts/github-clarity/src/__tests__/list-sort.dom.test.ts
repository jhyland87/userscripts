import { resetGm } from '@userscripts/lib/testing/gm-stub';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetPage, setPath, settle, stubFetch } from './helpers';

// p-queue cannot be constructed under happy-dom.
vi.mock('p-queue', () => ({
  default: class {
    add<T>(task: () => Promise<T>) {
      return task();
    }
  },
}));

const LABELS = [
  'Most code changes',
  'Fewest code changes',
  'Most total changes',
  'Fewest total changes',
];

async function load(sizeSort = true) {
  const sort = await import('../list-sort');
  const { settings } = await import('../settings');
  settings.sizeSort = sizeSort;
  return { ...sort, settings };
}

const CLASSIC_MENU =
  `<details open><div>` +
  `<a role="menuitemradio" aria-checked="true" class="selected" href="?sort=x">Newest</a>` +
  `<a role="menuitemradio" href="?s" id="lru" data-hotkey="l"><span id="lru-label">Least recently updated</span></a>` +
  `<a role="menuitemradio" href="?b">Best match</a></div></details>`;

const reactItem = (id: string, label: string, checked: boolean): string =>
  `<li role="menuitemradio" aria-checked="${checked}" id="${id}" aria-labelledby="${id}--label">` +
  `<div><span id="${id}--label">${label}</span></div></li>`;

const REACT_MENU =
  `<ul role="menu"><li role="none"><ul role="group">` +
  reactItem('a', 'Created on', true) +
  reactItem('b', 'Total comments', false) +
  reactItem('c', 'Best match', false) +
  `</ul></li></ul>`;

const items = () => [...document.querySelectorAll<HTMLElement>('.noise-free-sort-item')];
const natives = () =>
  [
    ...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]:not(.noise-free-sort-item)'),
  ].map((item) => [item.getAttribute('aria-checked'), item.classList.contains('selected')]);

beforeEach(() => {
  resetGm();
  vi.resetModules();
  resetPage('/o/r/pulls');
});

describe.each([
  ['classic', CLASSIC_MENU],
  ['React', REACT_MENU],
])('ensureSortMenu on the %s menu', (_name, menu) => {
  beforeEach(() => {
    document.body.innerHTML = menu;
  });

  it('leaves the menu alone when sorting is off', async () => {
    const before = document.body.innerHTML;
    (await load(false)).ensureSortMenu();
    expect(document.body.innerHTML).toBe(before);
  });

  it('adds four items after "Best match", once', async () => {
    const { ensureSortMenu } = await load();
    ensureSortMenu();
    ensureSortMenu();
    expect(items().map((item) => item.textContent)).toEqual(LABELS);
    const all = [...items()[0]!.parentElement!.children];
    expect(all.slice(-5).map((item) => item.textContent)).toEqual(['Best match', ...LABELS]);
    for (const item of items()) {
      expect(item.matches('[id], [data-hotkey], [aria-labelledby]')).toBe(false);
      expect(item.querySelector('[id]')).toBeNull();
      expect(item.getAttribute('aria-checked')).toBe('false');
    }
  });

  it('checks the active sort and restores GitHub’s choice afterwards', async () => {
    const original = natives();
    const { ensureSortMenu } = await load();
    location.hash = '#noise-sort=code-desc';
    ensureSortMenu();
    expect(items().map((item) => item.getAttribute('aria-checked'))).toEqual([
      'true',
      'false',
      'false',
      'false',
    ]);
    expect(items()[0]?.classList.contains('selected')).toBe(true);
    expect(natives()).toEqual(original.map(() => ['false', false]));

    location.hash = '';
    ensureSortMenu();
    expect(natives()).toEqual(original);
    expect(items()[0]?.getAttribute('aria-checked')).toBe('false');
  });

  it('removes its items when sorting is turned off', async () => {
    const original = natives();
    const { ensureSortMenu, settings } = await load();
    location.hash = '#noise-sort=all-asc';
    ensureSortMenu();
    settings.sizeSort = false;
    ensureSortMenu();
    expect(items()).toEqual([]);
    expect(natives()).toEqual(original);
  });

  it('does nothing off a pull list', async () => {
    setPath('/o/r/issues');
    (await load()).ensureSortMenu();
    expect(items()).toEqual([]);
  });
});

describe('choosing a sort', () => {
  it('closes the classic menu and sets the hash', async () => {
    document.body.innerHTML = CLASSIC_MENU;
    (await load()).ensureSortMenu();
    expect(items()[1]?.getAttribute('href')).toBe('#noise-sort=code-asc');
    items()[1]?.click();
    expect(location.hash).toBe('#noise-sort=code-asc');
    expect(document.querySelector('details')?.hasAttribute('open')).toBe(false);
  });

  it('sends Escape to the React menu and sets the hash', async () => {
    document.body.innerHTML = REACT_MENU;
    (await load()).ensureSortMenu();
    const keys: string[] = [];
    const listener = (event: KeyboardEvent): void => {
      keys.push(event.key);
    };
    document.addEventListener('keydown', listener);
    items()[2]?.click();
    document.removeEventListener('keydown', listener);
    expect(keys).toEqual(['Escape']);
    expect(location.hash).toBe('#noise-sort=all-desc');
  });

  it('adds nothing when the menu has no known item', async () => {
    document.body.innerHTML = '<div><a role="menuitemradio">Newest</a></div>';
    (await load()).ensureSortMenu();
    expect(items()).toEqual([]);
  });
});

/** A diff adding `code` lines to a source file and `noise` lines to a README. */
const diff = (code: number, noise: number): string =>
  `diff --git a/a.ts b/a.ts\n@@ -0 +1 @@\n${'+c\n'.repeat(code)}` +
  `diff --git a/README.md b/README.md\n@@ -0 +1 @@\n${'+n\n'.repeat(noise)}`;

// code / all: PR1 1/11, PR2 5/5, PR3 3/4.
const SIZES: Record<string, [number, number]> = { 1: [1, 10], 2: [5, 0], 3: [3, 1] };

const list = (numbers: number[]): string =>
  `<ul>${numbers
    .map((n) => `<li class="listItem__a"><a href="/o/r/pull/${n}">t</a></li>`)
    .join('')}</ul>`;

const order = (): number[] =>
  [...document.querySelectorAll('li a')].map((a) =>
    Number(a.getAttribute('href')?.split('/').pop()),
  );

const stubSizes = (sizes: Record<string, [number, number]> = SIZES) =>
  stubFetch((url) => {
    const size = sizes[url.replace(/^.*\/(\d+)\.diff$/, '$1')];
    return size ? new Response(diff(...size)) : new Response('', { status: 500 });
  });

async function sortBy(apply: () => Promise<void>, key: string): Promise<number[]> {
  location.hash = key ? `#noise-sort=${key}` : '';
  await apply();
  return order();
}

describe('applyListSort', () => {
  beforeEach(() => {
    document.body.innerHTML = list([1, 2, 3]);
    stubSizes();
  });

  it.each([
    ['code-desc', [2, 3, 1]],
    ['code-asc', [1, 3, 2]],
    ['all-desc', [1, 2, 3]],
    ['all-asc', [3, 2, 1]],
  ])('%s orders the rows %j', async (key, expected) => {
    const { applyListSort } = await load();
    expect(await sortBy(applyListSort, key)).toEqual(expected);
  });

  it('switches sorts and restores GitHub’s order', async () => {
    const { applyListSort } = await load();
    expect(await sortBy(applyListSort, 'code-desc')).toEqual([2, 3, 1]);
    expect(await sortBy(applyListSort, 'all-asc')).toEqual([3, 2, 1]);
    expect(await sortBy(applyListSort, '')).toEqual([1, 2, 3]);
  });

  it('restores the order of rows that replaced the sorted ones', async () => {
    stubSizes({ 1: [1, 0], 2: [5, 0], 3: [3, 0], 4: [4, 0] });
    const { applyListSort } = await load();
    expect(await sortBy(applyListSort, 'code-desc')).toEqual([2, 3, 1]);
    // The list re-renders in the same container (e.g. the next page of results).
    const ul = document.querySelector('ul')!;
    ul.innerHTML = new DOMParser()
      .parseFromString(list([3, 4]), 'text/html')
      .querySelector('ul')!.innerHTML;
    expect(await sortBy(applyListSort, 'code-desc')).toEqual([4, 3]);
    expect(await sortBy(applyListSort, '')).toEqual([3, 4]);
  });

  it.each(['code-desc', 'code-asc'])('keeps GitHub’s order for ties (%s)', async (key) => {
    stubSizes({ 1: [2, 0], 2: [2, 0], 3: [2, 0] });
    const { applyListSort } = await load();
    expect(await sortBy(applyListSort, key)).toEqual([1, 2, 3]);
  });

  it.each(['code-desc', 'code-asc'])('sinks failed diffs to the bottom (%s)', async (key) => {
    stubSizes({ 3: [3, 0] });
    const { applyListSort } = await load();
    expect(await sortBy(applyListSort, key)).toEqual([3, 1, 2]);
  });

  it('does not reorder again for the same sort and rows', async () => {
    const { applyListSort } = await load();
    await sortBy(applyListSort, 'code-desc');
    const container = document.querySelector('ul')!;
    container.prepend(container.lastElementChild!);
    await applyListSort();
    expect(order()).toEqual([1, 2, 3]);
  });

  it('drops a sort that was replaced while loading', async () => {
    const { applyListSort } = await load();
    location.hash = '#noise-sort=code-desc';
    const first = applyListSort();
    location.hash = '#noise-sort=code-asc';
    await Promise.all([first, applyListSort()]);
    await settle();
    expect(order()).toEqual([1, 3, 2]);
  });

  it.each([
    ['sorting is off', false, '/o/r/pulls'],
    ['the page is not a pull list', true, '/o/r/issues'],
  ])('does nothing when %s', async (_name, sizeSort, path) => {
    setPath(path);
    const fetchMock = stubSizes();
    const { applyListSort } = await load(sizeSort);
    expect(await sortBy(applyListSort, 'code-desc')).toEqual([1, 2, 3]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does nothing without rows', async () => {
    document.body.innerHTML = '';
    const { applyListSort } = await load();
    await expect(sortBy(applyListSort, 'code-desc')).resolves.toEqual([]);
  });
});

describe('clearListSort', () => {
  it.each([
    ['#noise-sort=code-desc', ''],
    ['#readme', '#readme'],
    ['#noise-sort=other', '#noise-sort=other'],
  ])('%s → %j', async (hash, expected) => {
    setPath(`/o/r/pulls?q=x${hash}`);
    (await load()).clearListSort();
    expect(location.hash).toBe(expected);
    expect(location.search).toBe('?q=x');
  });
});
