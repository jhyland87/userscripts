/** Items requested from an archive per call (both services cap at 100). */
export const ARCHIVE_PAGE_SIZE = 100;

/** Smaller page PullPush is asked for when a full one fails (it times out on big pages). */
export const PULLPUSH_RETRY_SIZE = 25;

/** Restored items added below Reddit's own feed per scroll step. */
export const RENDER_BATCH_SIZE = 25;

/** How close (px below the viewport) the end of the feed must be to load more. */
export const SCROLL_MARGIN_PX = 1200;

export const REQUEST_TIMEOUT_MS = 15_000;

/** Wait after a failed archive request, multiplied by the number of failures so far. */
export const RETRY_DELAY_MS = 30_000;

/** Failed requests in a row before a stream gives up. */
export const MAX_FAILURES = 3;

/** How long a cached archive page is reused. */
export const CACHE_TTL_MS = 30 * 60 * 1000;

/** Prefix of every cache entry in GM storage. */
export const CACHE_PREFIX = 'cache:';

/** How long to wait for Reddit's feed before adding a container of our own. */
export const FEED_WAIT_MS = 3000;

/** Sent to Arctic Shift so its operator can tell clients apart. */
export const META_APP = 'reddit-profile-rehydration-userscript';

/** Widest preview picked for a restored image. */
export const MAX_IMAGE_WIDTH = 1080;

export const STORAGE_KEYS = {
  posts: 'settings:posts',
  comments: 'settings:comments',
  cache: 'settings:cache',
  hideBrokenMedia: 'settings:hide-broken-media',
} as const;
