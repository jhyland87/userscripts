import { el } from '@userscripts/lib/element';
import { log } from '@userscripts/lib/log';
import { parsePage, type ArchivePage, type ArchivedItem, type ItemKind } from './archive';
import {
  FEED_WAIT_MS,
  MAX_FAILURES,
  RENDER_BATCH_SIZE,
  RETRY_DELAY_MS,
  SCROLL_MARGIN_PX,
} from './config';
import { findLiveImages, type ImageProbe } from './media';
import {
  findEmptyState,
  findFeed,
  hasNativeLoader,
  kindsForTab,
  OWN_ATTRIBUTE,
  scanNativeItems,
  type NativeItem,
  type ProfileRoute,
} from './page';
import { renderItem, type PreparedItem } from './render';
import type { Settings } from './settings';

/** Loads one archive page; `preferred` names the service that served earlier pages. */
export type PageLoader = (
  kind: ItemKind,
  username: string,
  before?: number,
  preferred?: string,
) => Promise<ArchivePage>;

/** What a {@link Rehydrator} needs from the outside; all replaceable in tests. */
export interface RehydratorDeps {
  readonly loadPage: PageLoader;
  /** Checks whether an image still loads; defaults to loading it. */
  readonly probe?: ImageProbe;
  /** Called when a later {@link Rehydrator.reconcile} is needed. */
  readonly requestReconcile: () => void;
  /** Current time in ms. */
  readonly now?: () => number;
}

/** Paging state of one kind of content. */
interface Stream {
  readonly kind: ItemKind;
  /** Oldest `created_utc` fetched so far; the next page asks for items before it. */
  cursor?: number;
  service?: string;
  loading: boolean;
  exhausted: boolean;
  failures: number;
  /** Earliest time (ms) the next request may start. */
  retryAt: number;
}

/** An archived item waiting to be shown. */
interface Entry {
  readonly item: ArchivedItem;
  readonly service: string;
  state: 'new' | 'preparing' | 'ready' | 'skipped';
  prepared?: PreparedItem;
}

/**
 * Restores one profile tab: pages through the archives, drops what Reddit
 * already shows, and places the rest in the feed by date.
 *
 * Items newer than Reddit's oldest rendered item go in between Reddit's own.
 * Older ones wait while Reddit can still load more of its own, then are added
 * at the end a batch at a time as the end of the feed nears the viewport.
 */
export class Rehydrator {
  private readonly streams: Stream[];
  /** Waiting items, newest first. */
  private queue: Entry[] = [];
  /** Fullnames ever queued, so overlapping pages don't repeat items. */
  private readonly seen = new Set<string>();
  private readonly rendered = new Map<string, Element>();
  private readonly startedAt: number;
  private readonly now: () => number;
  private sentinel?: HTMLElement;
  /** Reddit's empty-profile block, hidden while restored items are shown. */
  private emptyState?: HTMLElement;
  private restoredCount = 0;
  private disposed = false;

  constructor(
    readonly route: ProfileRoute,
    private readonly settings: Settings,
    private readonly deps: RehydratorDeps,
  ) {
    this.now = deps.now ?? Date.now;
    this.startedAt = this.now();
    this.streams = kindsForTab(route.tab, settings).map((kind) => ({
      kind,
      loading: false,
      exhausted: false,
      failures: 0,
      retryAt: 0,
    }));
  }

  /**
   * Bring the page in line with what is known: remove restored items Reddit now
   * shows itself, place the ones that are ready, and fetch more when needed.
   * Safe to call at any time; does nothing when there is nothing to change.
   * @returns Nothing.
   * @example
   * ```typescript
   * const rehydrator = new Rehydrator(route, settings, deps);
   * rehydrator.reconcile(); // call again on every feed mutation and scroll
   * ```
   */
  reconcile(): void {
    if (this.disposed || this.streams.length === 0) return;
    const feed = this.locateFeed();
    if (!feed) {
      this.fetchWhereNeeded(Number.POSITIVE_INFINITY, false);
      return;
    }
    const natives = scanNativeItems(feed);
    this.dropDuplicates(natives);

    const dated = natives.filter((native) => native.createdUtc !== undefined);
    const oldestNative = Math.min(
      Number.POSITIVE_INFINITY,
      ...dated.map((native) => native.createdUtc ?? Number.POSITIVE_INFINITY),
    );
    const nativeMore = hasNativeLoader(feed);
    const sentinel = this.placeSentinel(feed);
    const nearEnd = this.isNearEnd(sentinel);

    const tailStarved = this.placeReady(feed, sentinel, dated, nativeMore, nearEnd);
    this.fetchWhereNeeded(oldestNative, tailStarved && nearEnd && !nativeMore);
    this.updateStatus(sentinel, nativeMore);
  }

  /**
   * Stop working and remove everything this instance added to the page.
   * @returns Nothing.
   * @example
   * ```typescript
   * rehydrator.dispose(); // on leaving the profile tab
   * ```
   */
  dispose(): void {
    this.disposed = true;
    for (const element of this.rendered.values()) element.remove();
    this.rendered.clear();
    this.sentinel?.remove();
    if (this.emptyState) this.emptyState.style.display = '';
    this.queue = [];
  }

  /**
   * Find Reddit's feed, or after a grace period add a container of our own
   * (a fully hidden profile may render no feed at all).
   * @returns The element restored items go in, or `undefined` while still waiting.
   */
  private locateFeed(): Element | undefined {
    const feed = findFeed(document);
    if (feed) return feed;
    const emptyState = findEmptyState(document);
    if (!emptyState && this.now() - this.startedAt < FEED_WAIT_MS) {
      setTimeout(this.deps.requestReconcile, FEED_WAIT_MS);
      return undefined;
    }
    const own = el('div', { className: 'rpr-feed', attrs: { [OWN_ATTRIBUTE]: 'feed' } });
    // Restored items take the empty-profile block's place when there is one.
    if (emptyState) emptyState.before(own);
    else (document.querySelector('main') ?? document.body).append(own);
    return own;
  }

  /**
   * Forget archived items that Reddit shows itself.
   * @param natives - Reddit's own items in the feed.
   */
  private dropDuplicates(natives: readonly NativeItem[]): void {
    const shown = new Set(natives.map((native) => native.fullname));
    this.queue = this.queue.filter((entry) => !shown.has(entry.item.fullname));
    for (const [fullname, element] of this.rendered) {
      if (!shown.has(fullname)) continue;
      element.remove();
      this.rendered.delete(fullname);
    }
  }

  /**
   * Keep the end-of-feed marker as the feed's last child.
   * @param feed - The feed.
   * @returns The marker.
   */
  private placeSentinel(feed: Element): HTMLElement {
    this.sentinel ??= el('div', {
      className: 'rpr-status',
      attrs: { [OWN_ATTRIBUTE]: 'status', role: 'status' },
    });
    if (feed.lastElementChild !== this.sentinel) feed.append(this.sentinel);
    return this.sentinel;
  }

  /**
   * Whether the end of the feed is within reach of the viewport.
   * @param sentinel - The end-of-feed marker.
   * @returns `true` when more items should be added at the end.
   */
  private isNearEnd(sentinel: Element): boolean {
    return sentinel.getBoundingClientRect().top < window.innerHeight + SCROLL_MARGIN_PX;
  }

  /**
   * The date down to which every stream has been fetched: items newer than it
   * can be placed without a later page turning up something that belongs above them.
   * @returns Epoch seconds; `-Infinity` once every stream is exhausted.
   */
  private horizon(): number {
    let horizon = Number.NEGATIVE_INFINITY;
    for (const stream of this.streams) {
      if (stream.exhausted) continue;
      horizon = Math.max(horizon, stream.cursor ?? Number.POSITIVE_INFINITY);
    }
    return horizon;
  }

  /**
   * Insert ready items in date order, stopping at the first that can't go in yet.
   * @param feed - The feed.
   * @param sentinel - The end-of-feed marker.
   * @param dated - Reddit's items that carry a date, in page order.
   * @param nativeMore - Reddit can still load older items of its own.
   * @param nearEnd - The end of the feed is near the viewport.
   * @returns `true` when the end of the feed could take more items than are fetched.
   */
  private placeReady(
    feed: Element,
    sentinel: Element,
    dated: readonly NativeItem[],
    nativeMore: boolean,
    nearEnd: boolean,
  ): boolean {
    const horizon = this.horizon();
    let tailBudget = nearEnd && !nativeMore ? RENDER_BATCH_SIZE : 0;
    let index = 0;
    for (; index < this.queue.length; index += 1) {
      const entry = this.queue[index];
      if (!entry || entry.item.createdUtc < horizon) break;
      if (entry.state === 'skipped') continue;
      const created = entry.item.createdUtc;
      const anchor = dated.find((native) => (native.createdUtc ?? 0) < created);
      if (!anchor && tailBudget <= 0) break;
      if (entry.state !== 'ready' || !entry.prepared) {
        this.prepareFrom(index);
        break;
      }
      this.hideEmptyState();
      const element = renderItem(entry.prepared, this.now());
      feed.insertBefore(element, anchor?.element ?? sentinel);
      this.rendered.set(entry.item.fullname, element);
      this.restoredCount += 1;
      if (!anchor) tailBudget -= 1;
    }
    const next = this.queue[index];
    const ranOut = !next || next.item.createdUtc < horizon;
    this.queue.splice(0, index);
    return ranOut && tailBudget > 0;
  }

  /**
   * Hide Reddit's "likes to keep their posts hidden" block; called once there is
   * something to show in its place.
   */
  private hideEmptyState(): void {
    const emptyState = findEmptyState(document);
    if (!emptyState || emptyState.style.display === 'none') return;
    emptyState.style.display = 'none';
    this.emptyState = emptyState;
  }

  /**
   * Start preparing the next batch of waiting items.
   * @param start - Index in the queue to start from.
   */
  private prepareFrom(start: number): void {
    for (const entry of this.queue.slice(start, start + RENDER_BATCH_SIZE)) {
      if (entry.state === 'new') void this.prepare(entry);
    }
  }

  /**
   * Check an item's images, then mark it ready or (per the user's setting) skipped.
   * @param entry - The queue entry.
   * @returns Resolves once the entry's state is final.
   */
  private async prepare(entry: Entry): Promise<void> {
    entry.state = 'preparing';
    const { item, service } = entry;
    const liveImages =
      item.kind === 'post' ? await findLiveImages(item.images, this.deps.probe) : [];
    const broken = item.kind === 'post' && item.expectsMedia && liveImages.length === 0;
    if (broken && this.settings.hideBrokenMedia) {
      entry.state = 'skipped';
    } else {
      entry.prepared = { item, service, liveImages };
      entry.state = 'ready';
    }
    this.deps.requestReconcile();
  }

  /**
   * Fetch the next page of each stream that is behind.
   * @param oldestNative - Date of Reddit's oldest rendered item (`Infinity` when none).
   * @param tailStarved - The end of the feed is in reach and has run out of fetched items.
   */
  private fetchWhereNeeded(oldestNative: number, tailStarved: boolean): void {
    const horizon = this.horizon();
    for (const stream of this.streams) {
      if (stream.exhausted || stream.loading || this.now() < stream.retryAt) continue;
      const behindReddit = stream.cursor !== undefined && stream.cursor > oldestNative;
      const limiting = stream.cursor !== undefined && stream.cursor >= horizon;
      if (stream.cursor === undefined || behindReddit || (tailStarved && limiting)) {
        void this.loadNext(stream);
      }
    }
  }

  /**
   * Fetch a stream's next page and queue the items not seen before.
   * @param stream - The stream.
   * @returns Resolves once the page is queued or the failure is recorded.
   */
  private async loadNext(stream: Stream): Promise<void> {
    stream.loading = true;
    try {
      const page = await this.deps.loadPage(
        stream.kind,
        this.route.username,
        stream.cursor,
        stream.service,
      );
      if (this.disposed) return;
      this.acceptPage(stream, page);
    } catch (error) {
      stream.failures += 1;
      stream.retryAt = this.now() + RETRY_DELAY_MS * stream.failures;
      if (stream.failures >= MAX_FAILURES) stream.exhausted = true;
      else setTimeout(this.deps.requestReconcile, RETRY_DELAY_MS * stream.failures);
      log.warn(`could not load ${stream.kind}s of ${this.route.username}`, error);
    } finally {
      stream.loading = false;
    }
    this.deps.requestReconcile();
  }

  /**
   * Queue a fetched page's items and advance the stream's cursor.
   * @param stream - The stream the page belongs to.
   * @param page - The fetched page.
   */
  private acceptPage(stream: Stream, page: ArchivePage): void {
    const items = parsePage(stream.kind, page);
    const oldest = Math.min(...items.map((item) => item.createdUtc));
    // An empty page, or one that doesn't move the cursor back, ends the history.
    if (items.length === 0 || (stream.cursor !== undefined && oldest >= stream.cursor)) {
      stream.exhausted = true;
      return;
    }
    stream.failures = 0;
    stream.cursor = oldest;
    stream.service = page.service;
    for (const item of items) {
      if (this.seen.has(item.fullname)) continue;
      this.seen.add(item.fullname);
      this.queue.push({ item, service: page.service, state: 'new' });
    }
    this.queue.sort((a, b) => b.item.createdUtc - a.item.createdUtc);
  }

  /**
   * Describe progress in the end-of-feed marker.
   * @param sentinel - The marker.
   * @param nativeMore - Reddit can still load older items of its own.
   */
  private updateStatus(sentinel: HTMLElement, nativeMore: boolean): void {
    const failed = this.streams.some((stream) => stream.failures >= MAX_FAILURES);
    const finished = this.streams.every((stream) => stream.exhausted) && this.queue.length === 0;
    let text = '';
    if (failed) text = 'The archives could not be reached. Reload the page to try again.';
    else if (!finished && !nativeMore) text = 'Loading archived items…';
    else if (finished && this.restoredCount > 0) text = 'No more archived items.';
    else if (finished && !nativeMore) text = 'The archives have nothing more for this profile.';
    if (sentinel.textContent !== text) sentinel.textContent = text;
  }
}
