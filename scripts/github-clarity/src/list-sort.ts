import { findTextNode } from '@userscripts/lib/dom';
import { changeSize } from './diff';
import { listRows, rowBase, rowTotals } from './pr-list';
import { isPullList } from './routes';
import { settings } from './settings';

// GitHub cannot sort by diff size, so these extra Sort menu items reorder the
// rows of the current page client-side. The choice lives in the URL hash.
const SORTS: ReadonlyArray<readonly [key: string, label: string]> = [
  ['code-desc', 'Most code changes'],
  ['code-asc', 'Fewest code changes'],
  ['all-desc', 'Most total changes'],
  ['all-asc', 'Fewest total changes'],
];
const ITEM_CLASS = 'noise-free-sort-item';
const SORT_HASH = '#noise-sort=';
const MENU_ITEM = '[role^="menuitem"]';
// A native item to clone: the classic menu's, else the React menu's.
const TEMPLATE_LABELS = ['Least recently updated', 'Total comments'];

/** Where the extra items go and what they are cloned from. */
interface SortMenu {
  readonly template: HTMLElement;
  readonly templateLabel: string;
  readonly parent: HTMLElement;
  readonly natives: HTMLElement[];
}

/** Each list's rows in GitHub's order, to restore it and break ties. */
const originalOrder = new WeakMap<Element, HTMLElement[]>();
let sortSignature: string | undefined;

/**
 * The size sort selected in a URL hash.
 * @param hash - `location.hash`.
 * @returns The sort key, or `undefined` when the hash names none.
 * @example
 * ```typescript
 * listSortKey('#noise-sort=code-desc'); // 'code-desc'
 * listSortKey('#readme'); // undefined
 * ```
 */
export function listSortKey(hash: string): string | undefined {
  const key = hash.startsWith(SORT_HASH) ? hash.slice(SORT_HASH.length) : '';
  return SORTS.some(([known]) => known === key) ? key : undefined;
}

/**
 * The active size sort, if the feature is on.
 * @returns The sort key, or `undefined`.
 */
function activeSort(): string | undefined {
  return settings.sizeSort ? listSortKey(location.hash) : undefined;
}

/**
 * A menu item's visible label.
 * @param item - The menu item.
 * @returns Its trimmed text.
 */
function labelOf(item: Element): string {
  return item.textContent?.trim() ?? '';
}

/**
 * Locate the list's Sort menu, when it is rendered (React builds it on open).
 * @returns The menu's parts, or `undefined`.
 */
function findSortMenu(): SortMenu | undefined {
  const items = [...document.querySelectorAll<HTMLElement>(MENU_ITEM)];
  for (const templateLabel of TEMPLATE_LABELS) {
    const template = items.find((item) => labelOf(item) === templateLabel);
    const parent = template?.parentElement;
    if (!template || !parent) continue;
    const natives = [...parent.children].filter(
      (child): child is HTMLElement =>
        child instanceof HTMLElement &&
        child.matches(MENU_ITEM) &&
        !child.classList.contains(ITEM_CLASS),
    );
    return { template, templateLabel, parent, natives };
  }
  return undefined;
}

/**
 * Uncheck a native item while a size sort is active, and restore its original
 * state when none is.
 * @param item - A native menu item.
 * @param sizeSortActive - Whether a size sort is selected.
 */
function setNativeChecked(item: HTMLElement, sizeSortActive: boolean): void {
  item.dataset.noiseNative ??= `${item.getAttribute('aria-checked') ?? ''}|${String(item.classList.contains('selected'))}`;
  const [checked = '', selected = 'false'] = sizeSortActive
    ? ['false', 'false']
    : item.dataset.noiseNative.split('|');
  if (checked === '') item.removeAttribute('aria-checked');
  else item.setAttribute('aria-checked', checked);
  item.classList.toggle('selected', selected === 'true');
}

/**
 * Clone a native item into one of the size sorts, so it picks up the menu's
 * markup and styling.
 * @param menu - The Sort menu.
 * @param key - The sort key.
 * @param label - The item's label.
 * @returns The new item.
 */
function createSortItem(menu: SortMenu, key: string, label: string): HTMLElement {
  const item = menu.template.cloneNode(true);
  if (!(item instanceof HTMLElement)) throw new Error('sort menu item is not an element');
  item.classList.add(ITEM_CLASS);
  item.dataset.noiseSort = key;
  for (const attribute of ['id', 'data-hotkey', 'aria-keyshortcuts', 'aria-labelledby']) {
    item.removeAttribute(attribute);
  }
  for (const labelled of item.querySelectorAll('[id]')) labelled.removeAttribute('id');
  if (item instanceof HTMLAnchorElement) item.href = `${SORT_HASH}${key}`;
  const text = findTextNode(item, menu.templateLabel);
  if (text) text.data = label;
  item.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    // Close the menu: classic menus are <details>, React ones close on Escape.
    const details = item.closest('details');
    if (details) details.removeAttribute('open');
    else item.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    location.hash = `${SORT_HASH}${key}`;
  });
  return item;
}

/**
 * Keep the Sort menu's size-sort items in step with the setting and the
 * current choice: add them when enabled, remove them when disabled.
 * @example
 * ```typescript
 * ensureSortMenu(); // call again whenever the page or the hash changes
 * ```
 */
export function ensureSortMenu(): void {
  if (!isPullList(location.pathname)) return;
  if (!settings.sizeSort && !document.querySelector(`.${ITEM_CLASS}`)) return;
  const menu = findSortMenu();
  if (!menu) return;
  const active = activeSort();
  for (const native of menu.natives) setNativeChecked(native, active !== undefined);
  const existing = menu.parent.querySelectorAll<HTMLElement>(`.${ITEM_CLASS}`);
  if (!settings.sizeSort) {
    for (const item of existing) item.remove();
    return;
  }
  if (existing.length === 0) {
    let after = menu.natives.find((item) => labelOf(item) === 'Best match') ?? menu.template;
    for (const [key, label] of SORTS) {
      const item = createSortItem(menu, key, label);
      after.after(item);
      after = item;
    }
  }
  for (const item of menu.parent.querySelectorAll<HTMLElement>(`.${ITEM_CLASS}`)) {
    const on = item.dataset.noiseSort === active;
    item.setAttribute('aria-checked', String(on));
    item.classList.toggle('selected', on);
  }
}

/**
 * A row's change size, or `undefined` when its diff could not be loaded.
 * @param row - The list row.
 * @param field - `'code'` or `'all'`.
 * @returns The size.
 */
async function rowSize(row: HTMLElement, field: string): Promise<number | undefined> {
  try {
    return changeSize(await rowTotals(row), field);
  } catch {
    return undefined;
  }
}

/**
 * Reorder the current page's pull requests by the selected size sort, or put
 * GitHub's order back when none is selected.
 * @returns Resolves once the rows are in order.
 * @example
 * ```typescript
 * void applyListSort(); // call again whenever the page or the hash changes
 * ```
 */
export async function applyListSort(): Promise<void> {
  if (!isPullList(location.pathname)) return;
  const key = activeSort();
  // Nothing to sort or restore.
  if (!key && sortSignature === undefined) return;
  const rows = listRows();
  const container = rows[0]?.parentElement;
  if (!container) return;
  const own = rows.filter((row) => row.parentElement === container);
  const signature = `${key ?? ''}|${own.map(rowBase).sort().join()}`;
  if (signature === sortSignature) return;
  sortSignature = signature;

  // A remembered order only applies while it still covers the rows shown;
  // after the list re-renders with other rows, GitHub's order is the current one.
  const remembered = originalOrder.get(container);
  const original =
    remembered && own.every((row) => remembered.includes(row)) ? remembered : undefined;
  if (!key) {
    if (original) container.append(...original.filter((row) => own.includes(row)));
    return;
  }
  const order = original ?? own;
  originalOrder.set(container, order);
  const [field = 'code', direction] = key.split('-');
  const sizes = await Promise.all(own.map((row) => rowSize(row, field)));
  if (signature !== sortSignature) return;
  const rank = (row: HTMLElement): number => {
    const index = order.indexOf(row);
    return index < 0 ? Infinity : index;
  };
  const sorted = own
    .map((row, index) => ({ row, size: sizes[index] }))
    .sort((a, b) => {
      // Failed loads sink to the bottom; ties keep GitHub's order.
      if (a.size === undefined || b.size === undefined) {
        if (a.size === b.size) return rank(a.row) - rank(b.row);
        return a.size === undefined ? 1 : -1;
      }
      const difference = direction === 'asc' ? a.size - b.size : b.size - a.size;
      return difference || rank(a.row) - rank(b.row);
    });
  container.append(...sorted.map(({ row }) => row));
}

/**
 * Drop the size sort from the URL (when the feature is turned off).
 * @example
 * ```typescript
 * clearListSort(); // '#noise-sort=code-desc' is removed from the address bar
 * ```
 */
export function clearListSort(): void {
  if (!listSortKey(location.hash)) return;
  history.replaceState(history.state, '', location.pathname + location.search);
}
