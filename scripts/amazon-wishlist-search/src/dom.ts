import { SELECTORS } from './config';
import { normalizeName } from './name-match';

/**
 * DOM helpers — always re-resolve against the live popover, since Amazon
 * rebuilds it whenever a product variant is selected.
 */

export const getPopover = (): HTMLElement | null =>
  document.querySelector<HTMLElement>(SELECTORS.popover);

export const getPopoverInner = (): HTMLElement | null =>
  getPopover()?.querySelector<HTMLElement>(SELECTORS.popoverInner) ?? null;

export const getListUl = (): HTMLUListElement | null =>
  getPopover()?.querySelector<HTMLUListElement>(SELECTORS.listUl) ?? null;

export const getListItems = (): HTMLElement[] => {
  const popover = getPopover();
  if (!popover) return [];
  return Array.from(popover.querySelectorAll<HTMLElement>(SELECTORS.listItem));
};

export const getSearchInput = (): HTMLInputElement | null =>
  getPopover()?.querySelector<HTMLInputElement>(SELECTORS.searchInput) ?? null;

export const getSearchWrap = (): HTMLElement | null =>
  getPopover()?.querySelector<HTMLElement>(SELECTORS.searchWrap) ?? null;

export const getResultCount = (): HTMLElement | null =>
  getPopover()?.querySelector<HTMLElement>(SELECTORS.resultCount) ?? null;

/** The list-name `<span>` inside a list `<li>` (used to read/highlight it). */
export const getListItemNameSpan = (item: Element): HTMLElement | null =>
  item.querySelector<HTMLElement>(SELECTORS.listItemName);

/**
 * Read the wishlist name out of a list `<li>`, whitespace-normalized so it
 * reads the way the row renders (see `name-match.ts`).
 */
export const getListItemName = (item: Element): string | null => {
  const text = getListItemNameSpan(item)?.textContent;
  return text == null ? null : normalizeName(text);
};

/**
 * "Open" means the popover exists *and* Amazon has marked it visible.
 * Used for ESC handling and search execution — not for injection.
 */
export const isListOpen = (): boolean => {
  const popover = getPopover();
  return !!popover && popover.getAttribute('aria-hidden') === 'false';
};

/**
 * Whether `node` is rendered, checking it and each ancestor up to `root`.
 */
const isShownWithin = (node: HTMLElement, root: HTMLElement): boolean => {
  for (let current: HTMLElement | null = node; current; current = current.parentElement) {
    const style = getComputedStyle(current);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    if (current === root) return true;
  }
  return true;
};

/**
 * Whether Amazon is still paging more lists into the popover, judged by a
 * visible spinner inside it.
 *
 * @returns `true` while a loading spinner is showing in the popover.
 * @example
 * ```typescript
 * isListLoading(); // true — more lists are on the way
 * ```
 * @category DOM
 * @group Queries
 * @source src/dom.ts
 */
export const isListLoading = (): boolean => {
  const popover = getPopover();
  if (!popover) return false;
  return Array.from(popover.querySelectorAll<HTMLElement>(SELECTORS.loadingIndicator)).some(
    (spinner) => isShownWithin(spinner, popover),
  );
};

/**
 * The nearest ancestor of `start` that actually scrolls, searched no further
 * than the popover itself, so scrolling it never scrolls the page.
 *
 * @param start - The element whose scroll container to find.
 * @returns The scrolling ancestor, or `null` if none inside the popover scrolls.
 * @example
 * ```typescript
 * findScrollParent(getListUl()); // the popover's scrolling content <div>
 * ```
 * @category DOM
 * @group Queries
 * @source src/dom.ts
 */
export const findScrollParent = (start: HTMLElement): HTMLElement | null => {
  const popover = getPopover();
  let node = start.parentElement;
  while (node) {
    const { overflowY } = getComputedStyle(node);
    const scrolls = overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay';
    if (scrolls && node.scrollHeight > node.clientHeight) return node;
    if (node === popover) return null;
    node = node.parentElement;
  }
  return null;
};
