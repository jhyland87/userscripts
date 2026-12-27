import { el } from '@userscripts/lib/element';
import PQueue from 'p-queue';
import { diffSquares, type DiffCount, type DiffTotals, isDiffTotals } from './diff';
import { embeddedListSha, isSha } from './embedded';
import { patternsSignature } from './noise';
import { fetchPullTotals } from './pull-totals';
import { diffSpans, errorMessage, statTitle } from './render';
import { isPullList, pullLinkBase } from './routes';
import { settings } from './settings';
import { readStat, writeStat } from './stat-cache';

// Classic lists are server-rendered rows; newer ones are a React list with hashed classes.
const CLASSIC_ROW = '.js-issue-row';
const ROW = `${CLASSIC_ROW}, li[class*="listItem"]`;
const STAT_CLASS = 'noise-free-list-diffstat';
const WRAP_CLASS = 'noise-free-list-wrap';
const RIGHT_CLASS = 'noise-free-list-right';
// Marks a stat placed in a React row. Its cell is styled through `:has()`, since
// React rewrites the cell's own class list whenever the list re-renders.
const REACT_STAT_CLASS = 'noise-free-list-react';
const CELL = `:has(> .${REACT_STAT_CLASS})`;
// GitHub marks the React list with this while its compact view is on.
const COMPACT = "[data-density='compact']";
const SMALL_CLASS = 'noise-free-list-small';
const SVG_NS = 'http://www.w3.org/2000/svg';

const OCTICON_PATHS = {
  'file-diff':
    'M1 1.75C1 .784 1.784 0 2.75 0h7.586c.464 0 .909.184 1.237.513l2.914 2.914c.329.328.513.773.513 1.237v9.586A1.75 1.75 0 0 1 13.25 16H2.75A1.75 1.75 0 0 1 1 14.25Zm1.75-.25a.25.25 0 0 0-.25.25v12.5c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25V4.664a.25.25 0 0 0-.073-.177l-2.914-2.914a.25.25 0 0 0-.177-.073ZM8 3.25a.75.75 0 0 1 .75.75v1.5h1.5a.75.75 0 0 1 0 1.5h-1.5v1.5a.75.75 0 0 1-1.5 0V7h-1.5a.75.75 0 0 1 0-1.5h1.5V4A.75.75 0 0 1 8 3.25Zm-3 8a.75.75 0 0 1 .75-.75h4.5a.75.75 0 0 1 0 1.5h-4.5a.75.75 0 0 1-.75-.75Z',
  'file-code':
    'M4 1.75C4 .784 4.784 0 5.75 0h5.586c.464 0 .909.184 1.237.513l2.914 2.914c.329.328.513.773.513 1.237v8.586A1.75 1.75 0 0 1 14.25 15h-9a.75.75 0 0 1 0-1.5h9a.25.25 0 0 0 .25-.25V6h-2.75A1.75 1.75 0 0 1 10 4.25V1.5H5.75a.25.25 0 0 0-.25.25v2.5a.75.75 0 0 1-1.5 0Zm1.72 4.97a.75.75 0 0 1 1.06 0l2 2a.75.75 0 0 1 0 1.06l-2 2a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734l1.47-1.47-1.47-1.47a.75.75 0 0 1 0-1.06ZM3.28 7.78 1.81 9.25l1.47 1.47a.751.751 0 0 1-.018 1.042.751.751 0 0 1-1.042.018l-2-2a.75.75 0 0 1 0-1.06l2-2a.751.751 0 0 1 1.042.018.751.751 0 0 1 .018 1.042Zm8.22-6.218V4.25c0 .138.112.25.25.25h2.688l-.011-.013-2.914-2.914-.013-.011Z',
};

/**
 * Styles for the list stat. Grid columns are icon | additions | deletions with
 * the squares on a third line; fixed widths keep every row's stat the same
 * shape. Sizes come from variables so the text-size setting can switch them.
 */
export const LIST_CSS = `
  .${RIGHT_CLASS} { width: auto !important; max-width: none !important; }
  .${WRAP_CLASS} { display: flex; align-items: flex-start; flex: none; margin-left: auto; }
  .noise-free-comment-slot { flex: 0 0 44px; }
  :root {
    --noise-free-font: 12px;
    --noise-free-line: 16px;
    --noise-free-icon: 12px;
    --noise-free-square: 8px;
    --noise-free-add: 52px;
    --noise-free-del: 50px;
  }
  /* The small size is also used whenever GitHub's list is in its compact density. */
  :root.${SMALL_CLASS},
  ${COMPACT} {
    --noise-free-font: 10px;
    --noise-free-line: 12px;
    --noise-free-icon: 10px;
    --noise-free-square: 6px;
    --noise-free-add: 44px;
    --noise-free-del: 42px;
  }
  /* React rows, comfortable view: the row's trailing cell gets one fixed width,
     wide enough for the stat plus any comment count. The stat is pinned to its
     left edge, so it starts at the same place in every row, with or without
     comments. The compact view keeps its own columns, so it is left alone. */
  :root:not(:has(${COMPACT})) ${CELL} {
    justify-content: flex-start !important;
    box-sizing: border-box;
    width: calc(var(--noise-free-icon) + var(--noise-free-add) + var(--noise-free-del) + 110px);
  }
  /* Centered, the three-line stat spans the title and subtitle lines exactly. */
  .${REACT_STAT_CLASS} { flex: none; align-self: center; margin-right: auto; }
  ${COMPACT} .${REACT_STAT_CLASS} { margin-right: 12px; }
  .${REACT_STAT_CLASS} .noise-free-list-grid { display: grid; }
  .noise-free-list-grid {
    display: inline-grid;
    grid-template-columns: var(--noise-free-icon) var(--noise-free-add) var(--noise-free-del);
    align-items: center;
    text-align: left;
    column-gap: 5px;
    row-gap: 1px;
    font-size: var(--noise-free-font);
    line-height: var(--noise-free-line);
    font-variant-numeric: tabular-nums;
  }
  .noise-free-list-grid svg { width: var(--noise-free-icon); height: var(--noise-free-icon); }
  .noise-free-list-squares { display: inline-flex; grid-column: 2 / -1; margin-top: 2px; }
  .noise-free-square {
    display: inline-block;
    width: var(--noise-free-square);
    height: var(--noise-free-square);
    margin-right: 1px;
    border-radius: 1px;
  }
  .noise-free-square-add {
    background-color: var(--bgColor-success-emphasis, var(--color-success-emphasis, #2da44e));
  }
  .noise-free-square-del {
    background-color: var(--bgColor-danger-emphasis, var(--color-danger-emphasis, #cf222e));
  }
  .noise-free-square-neutral {
    background-color: var(--bgColor-neutral-muted, var(--color-neutral-muted, rgba(175, 184, 193, 0.2)));
  }
`;

// Shared by the row stats and the size sort. Created on first use, once the
// settings (and with them the concurrency) have been loaded.
let queue: PQueue | undefined;
/** Each row's totals, so its diff is fetched once per page. */
const totalsByRow = new WeakMap<HTMLElement, Promise<DiffTotals>>();
let observer: IntersectionObserver | undefined;

/**
 * The pull request a list row is for.
 * @param row - A list row.
 * @returns `/owner/repo/pull/N`, or `''` when the row is not a pull request.
 * @example
 * ```typescript
 * rowBase(row); // '/owner/repo/pull/12'
 * ```
 */
export function rowBase(row: Element): string {
  for (const link of row.querySelectorAll('a[href*="/pull/"]')) {
    const base = pullLinkBase(link.getAttribute('href') ?? '', location.origin);
    if (base) return base;
  }
  return '';
}

/**
 * The pull request rows on the page, in document order.
 * @returns Classic or React list rows that link to a pull request.
 * @example
 * ```typescript
 * listRows().map(rowBase); // ['/owner/repo/pull/12', '/owner/repo/pull/11']
 * ```
 */
export function listRows(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(ROW)].filter((row) => rowBase(row) !== '');
}

/**
 * A listed pull request's head commit. Classic rows carry it in the checks
 * status (a pending `input[name=oid]`, or URLs pointing at the commit); React
 * lists only have it in the page's embedded data.
 * @param row - The list row.
 * @param base - The row's `/owner/repo/pull/N`.
 * @returns The SHA, or `''` when unknown.
 */
function rowHeadSha(row: HTMLElement, base: string): string {
  const oid = row.querySelector<HTMLInputElement>('input[name="oid"]')?.value;
  if (isSha(oid)) return oid;
  for (const element of row.querySelectorAll('*')) {
    for (const { value } of element.attributes) {
      const sha = /\/commits?\/([0-9a-f]{40})/.exec(value)?.[1];
      if (sha) return sha;
    }
  }
  return embeddedListSha(base);
}

/**
 * Count a pull request's diff, reusing the cached count while its head is unchanged.
 * @param base - `/owner/repo/pull/N`.
 * @param sha - The head SHA, or `''` to skip the cache.
 * @returns The totals.
 * @throws Error when the diff cannot be loaded.
 */
async function fetchTotals(base: string, sha: string): Promise<DiffTotals> {
  const patterns = patternsSignature();
  const cached = readStat(base);
  if (sha && cached?.patterns === patterns && cached.sha === sha) return cached.totals;
  queue ??= new PQueue({ concurrency: settings.listConcurrency });
  const totals = await queue.add(() => fetchPullTotals(base));
  if (!isDiffTotals(totals)) throw new Error('diff fetch was cancelled');
  if (sha) writeStat(base, { sha, patterns, totals });
  return totals;
}

/**
 * A row's diff totals, fetched at most once per page.
 * @param row - The list row.
 * @returns The totals; rejects when the diff cannot be loaded.
 * @example
 * ```typescript
 * const { code } = await rowTotals(row);
 * ```
 */
export function rowTotals(row: HTMLElement): Promise<DiffTotals> {
  let totals = totalsByRow.get(row);
  if (!totals) {
    const base = rowBase(row);
    totals = fetchTotals(base, rowHeadSha(row, base));
    totalsByRow.set(row, totals);
  }
  return totals;
}

/**
 * Find or create the element a row's stat is rendered into.
 *
 * On classic rows the comment count moves into a fixed-width slot beside the
 * stat, so rows line up whether or not they have comments. React rows get the
 * stat at the left edge of their fixed-width trailing cell.
 * @param row - The list row.
 * @returns The stat element.
 */
function listStatEl(row: HTMLElement): HTMLElement {
  const existing = row.querySelector<HTMLElement>(`.${STAT_CLASS}`);
  if (existing) return existing;
  const stat = el('div', { className: `${STAT_CLASS} f6 no-wrap color-fg-muted ml-3` });
  if (!row.matches(CLASSIC_ROW)) {
    // The trailing grid cell; it is empty when the row has no comment count.
    const metadata =
      row.querySelector('[class*="metadata__"]')?.parentElement ?? row.lastElementChild ?? row;
    stat.classList.add(REACT_STAT_CLASS);
    metadata.prepend(stat);
    return stat;
  }
  const slot = el('div', { className: 'noise-free-comment-slot text-right' });
  const wrap = el('div', { className: WRAP_CLASS }, stat, slot);
  const right = row.querySelector('.text-right[class*="col-"]');
  if (!right) {
    wrap.classList.add('pt-2', 'pr-3');
    row.querySelector('.d-flex')?.append(wrap);
    return stat;
  }
  const comments = [...right.children].find((child) =>
    child.querySelector('.octicon-comment, a[aria-label*="comment" i]'),
  );
  if (comments) slot.append(comments);
  right.classList.add(RIGHT_CLASS);
  right.append(wrap);
  return stat;
}

/**
 * Build a small octicon with a tooltip.
 * @param name - Which icon.
 * @param label - Tooltip and accessible name.
 * @returns The icon's wrapper.
 */
function octicon(name: keyof typeof OCTICON_PATHS, label: string): HTMLElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('height', '10');
  svg.setAttribute('width', '10');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('class', `octicon octicon-${name}`);
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', OCTICON_PATHS[name]);
  svg.append(path);
  return el(
    'span',
    { className: 'd-inline-flex', title: label, attrs: { 'aria-label': label } },
    svg,
  );
}

/**
 * Render a row's stat: all changes, code changes, and squares for the code changes.
 * @param stat - The row's stat element.
 * @param totals - The pull request's totals.
 */
function renderListStat(stat: HTMLElement, totals: DiffTotals): void {
  const { code, noise } = totals;
  const all: Pick<DiffCount, 'add' | 'del'> = {
    add: code.add + noise.add,
    del: code.del + noise.del,
  };
  const squares = diffSquares(code).map((kind) =>
    el('span', { className: `noise-free-square noise-free-square-${kind}` }),
  );
  const grid = el(
    'div',
    { className: 'noise-free-list-grid' },
    octicon('file-diff', 'All changes'),
    ...diffSpans(all),
    octicon('file-code', 'Code changes'),
    ...diffSpans(code),
    el('span', { className: 'noise-free-list-squares' }, ...squares),
  );
  stat.replaceChildren(grid);
  stat.title = statTitle(totals);
}

/**
 * Load and render one row's stat.
 * @param row - The list row.
 * @returns Resolves once the stat shows a result or an error.
 */
async function loadListStat(row: HTMLElement): Promise<void> {
  const stat = listStatEl(row);
  stat.textContent = '…';
  stat.title = 'Counting non-noise lines…';
  try {
    const totals = await rowTotals(row);
    if (stat.isConnected) renderListStat(stat, totals);
  } catch (err) {
    stat.textContent = '?';
    stat.title = `Failed to load diff: ${errorMessage(err)}`;
  }
}

/**
 * The observer that loads a row's stat once the row nears the viewport.
 * @returns The shared observer.
 */
function rowObserver(): IntersectionObserver {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting || !(target instanceof HTMLElement)) continue;
        observer?.unobserve(target);
        void loadListStat(target);
      }
    },
    { rootMargin: '200px 0px' },
  );
  return observer;
}

/**
 * Apply the list text-size setting to the page.
 * @example
 * ```typescript
 * applyListFontSize(); // after loading or changing the setting
 * ```
 */
export function applyListFontSize(): void {
  document.documentElement.classList.toggle(SMALL_CLASS, settings.listFontSize === 'small');
}

/**
 * On pull request lists, start tracking any rows that do not have a stat yet
 * (when list stats are enabled). Compact-view rows are skipped, and cleared, unless the
 * compact setting is on.
 * @example
 * ```typescript
 * ensureListStats(); // call again whenever the page changes
 * ```
 */
export function ensureListStats(): void {
  // Other pages (e.g. Actions runs) use the same list markup and link to PRs.
  if (!settings.listStats || !isPullList(location.pathname)) return;
  for (const row of listRows()) {
    if (!settings.compactListStats && row.closest(COMPACT)) {
      if (row.dataset.noiseStat !== undefined) clearRow(row);
      continue;
    }
    const base = rowBase(row);
    // React reuses row elements across pages, so a changed PR resets the row.
    if (row.dataset.noiseStat === base) continue;
    if (row.dataset.noiseStat !== undefined) {
      totalsByRow.delete(row);
      row.querySelector(`.${STAT_CLASS}`)?.remove();
    }
    row.dataset.noiseStat = base;
    rowObserver().observe(row);
  }
}

/**
 * Remove one row's stat and put the row back as GitHub rendered it.
 * @param row - A tracked list row.
 */
function clearRow(row: HTMLElement): void {
  observer?.unobserve(row);
  totalsByRow.delete(row);
  delete row.dataset.noiseStat;
  const wrap = row.querySelector(`.${WRAP_CLASS}`);
  if (!wrap) {
    row.querySelector(`.${STAT_CLASS}`)?.remove();
    return;
  }
  wrap.parentElement?.classList.remove(RIGHT_CLASS);
  wrap.replaceWith(...(wrap.lastElementChild?.children ?? []));
}

/**
 * Remove every list stat and put the rows back as GitHub rendered them.
 * @example
 * ```typescript
 * removeListStats(); // after the user turns list stats off
 * ```
 */
export function removeListStats(): void {
  for (const row of document.querySelectorAll<HTMLElement>('[data-noise-stat]')) clearRow(row);
}
