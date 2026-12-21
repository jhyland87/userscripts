import type { ItemKind } from './archive';
import type { Settings } from './settings';

/** The profile tabs that list a redditor's own content. */
export type ProfileTab = 'overview' | 'posts' | 'comments';

/** A profile page the script acts on. */
export interface ProfileRoute {
  readonly username: string;
  readonly tab: ProfileTab;
}

/** A post or comment Reddit itself rendered in the feed. */
export interface NativeItem {
  /** Reddit fullname (`t3_…` or `t1_…`). */
  readonly fullname: string;
  /** Seconds since the epoch, when the element says. */
  readonly createdUtc?: number;
  /** The feed's direct child holding the item. */
  readonly element: Element;
}

/** Marks every element this script adds to the page. */
export const OWN_ATTRIBUTE = 'data-rpr';

const PROFILE_PATH = /^\/(?:user|u)\/([^/]+)\/?(?:(overview|submitted|comments)\/?)?$/i;
const FULLNAME = /^t[13]_[a-z0-9]+$/i;
const NATIVE_SELECTOR = 'shreddit-post, shreddit-profile-comment, shreddit-comment';
/** Attributes Reddit's elements keep their fullname in. */
const ID_ATTRIBUTES = ['id', 'post-id', 'comment-id', 'thingid'];
/** Reddit's lazy "next page" placeholder inside a profile feed. */
const LOADER_SELECTOR = 'faceplate-partial[src*="more-"]';

/**
 * Work out which profile tab a path shows.
 * @param pathname - `location.pathname`.
 * @returns The route, or `undefined` for anything but a profile's overview, posts or comments.
 * @example
 * ```typescript
 * parseProfileRoute('/user/spez/submitted/'); // { username: 'spez', tab: 'posts' }
 * parseProfileRoute('/user/spez/saved/'); // undefined
 * ```
 */
export function parseProfileRoute(pathname: string): ProfileRoute | undefined {
  const match = PROFILE_PATH.exec(pathname);
  const username = match?.[1];
  if (!username) return undefined;
  const segment = match[2]?.toLowerCase();
  if (segment === 'submitted') return { username, tab: 'posts' };
  if (segment === 'comments') return { username, tab: 'comments' };
  return { username, tab: 'overview' };
}

/**
 * The kinds of content to restore on a tab, given the user's settings.
 * @param tab - The profile tab.
 * @param settings - The user's settings.
 * @returns Zero, one or both kinds.
 * @example
 * ```typescript
 * kindsForTab('overview', { posts: true, comments: false, cache: true, hideBrokenMedia: false });
 * // ['post']
 * ```
 */
export function kindsForTab(tab: ProfileTab, settings: Settings): ItemKind[] {
  const kinds: ItemKind[] = [];
  if (settings.posts && tab !== 'comments') kinds.push('post');
  if (settings.comments && tab !== 'posts') kinds.push('comment');
  return kinds;
}

/**
 * Find the element Reddit lists the profile's items in.
 * @param root - Document to search.
 * @returns Reddit's feed, else a container this script added earlier, else `undefined`.
 * @example
 * ```typescript
 * const feed = findFeed(document);
 * ```
 */
export function findFeed(root: ParentNode): Element | undefined {
  return (
    root.querySelector('shreddit-feed') ??
    root.querySelector(`[${OWN_ATTRIBUTE}="feed"]`) ??
    undefined
  );
}

/**
 * Read the fullname an element of Reddit's carries.
 * @param element - A post or comment element.
 * @returns The fullname, or `undefined`.
 */
function readFullname(element: Element): string | undefined {
  for (const name of ID_ATTRIBUTES) {
    const value = element.getAttribute(name);
    if (value && FULLNAME.test(value)) return value.toLowerCase();
  }
  return undefined;
}

/**
 * Read when an element of Reddit's was created.
 * @param element - A post or comment element.
 * @returns Seconds since the epoch, or `undefined` when the element doesn't say.
 */
function readCreatedUtc(element: Element): number | undefined {
  const stamp =
    element.getAttribute('created-timestamp') ??
    element.getAttribute('created') ??
    element.querySelector('faceplate-timeago[ts]')?.getAttribute('ts') ??
    element.querySelector('time[datetime]')?.getAttribute('datetime');
  if (!stamp) return undefined;
  const time = Date.parse(stamp);
  return Number.isNaN(time) ? undefined : Math.trunc(time / 1000);
}

/**
 * The direct child of `feed` that contains `element`.
 * @param feed - The feed.
 * @param element - A descendant of the feed.
 * @returns That child (`element` itself when it is one).
 */
function topLevelChild(feed: Element, element: Element): Element {
  let current = element;
  while (current.parentElement && current.parentElement !== feed) current = current.parentElement;
  return current;
}

/**
 * List the posts and comments Reddit rendered in the feed, in page order.
 * @param feed - The feed element.
 * @returns One entry per item; items this script added are left out.
 * @example
 * ```typescript
 * scanNativeItems(feed).map((item) => item.fullname); // ['t3_1abc23', 't1_k9xyz1']
 * ```
 */
export function scanNativeItems(feed: Element): NativeItem[] {
  const items: NativeItem[] = [];
  for (const element of feed.querySelectorAll(NATIVE_SELECTOR)) {
    if (element.closest(`[${OWN_ATTRIBUTE}]`)) continue;
    const fullname = readFullname(element);
    if (!fullname) continue;
    const createdUtc = readCreatedUtc(element);
    items.push({
      fullname,
      element: topLevelChild(feed, element),
      ...(createdUtc !== undefined && { createdUtc }),
    });
  }
  return items;
}

/**
 * Whether Reddit still has older items of its own to load into the feed.
 * @param feed - The feed element.
 * @returns `true` while a "load more" placeholder is present.
 * @example
 * ```typescript
 * if (!hasNativeLoader(feed)) appendRestoredItems();
 * ```
 */
export function hasNativeLoader(feed: Element): boolean {
  return feed.querySelector(LOADER_SELECTOR) !== null;
}

/**
 * Find the "likes to keep their posts hidden" block Reddit shows on a hidden profile.
 * @param root - Document to search.
 * @returns The block, or `undefined` when the profile isn't showing it.
 * @example
 * ```typescript
 * findEmptyState(document)?.remove();
 * ```
 */
export function findEmptyState(root: ParentNode): HTMLElement | undefined {
  return root.querySelector<HTMLElement>('#empty-feed-content') ?? undefined;
}
