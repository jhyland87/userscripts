import { getProp, isRecord, isString } from '@userscripts/lib/guards';
import { log } from '@userscripts/lib/log';
import { ARCHIVE_PAGE_SIZE, META_APP, PULLPUSH_RETRY_SIZE } from './config';
import { getJson } from './http';
import { extractImages, type PostImage } from './media';

/** The two kinds of profile content the archives hold. */
export type ItemKind = 'post' | 'comment';

/** Fields shared by archived posts and comments. */
interface ArchivedBase {
  /** Reddit fullname, e.g. `t3_1abc23` (the id Reddit's own feed items carry). */
  readonly fullname: string;
  readonly author: string;
  readonly subreddit: string;
  /** Seconds since the epoch. */
  readonly createdUtc: number;
  /** Site-relative link to the item. */
  readonly permalink: string;
  readonly score: number;
}

/** A post read from an archive. */
export interface ArchivedPost extends ArchivedBase {
  readonly kind: 'post';
  readonly title: string;
  /** Markdown body of a text post; empty otherwise. */
  readonly selftext: string;
  /** What the post links to (an image, a page, or the post itself). */
  readonly url: string;
  readonly domain: string;
  readonly numComments: number;
  readonly over18: boolean;
  readonly flair?: string;
  /** Why the post is gone from its subreddit (`moderator`, `deleted`, …), when it is. */
  readonly removedBy?: string;
  /** The post was an image or gallery post, whether or not any image survives. */
  readonly expectsMedia: boolean;
  readonly images: readonly PostImage[];
  /** Direct video file of a Reddit-hosted video. */
  readonly videoUrl?: string;
}

/** A comment read from an archive. */
export interface ArchivedComment extends ArchivedBase {
  readonly kind: 'comment';
  /** Markdown body. */
  readonly body: string;
  /** Title of the post commented on, when the archive has it. */
  readonly linkTitle?: string;
}

export type ArchivedItem = ArchivedPost | ArchivedComment;

/** One archive response, trimmed to the fields this script reads. */
export interface ArchivePage {
  /** Name of the service that answered. */
  readonly service: string;
  readonly data: ReadonlyArray<Record<string, unknown>>;
}

/** An archive that can list a redditor's posts and comments. */
export interface ArchiveService {
  readonly name: string;
  /** URL of one page of `kind` by `username`, older than `before` (epoch seconds). */
  buildUrl(kind: ItemKind, username: string, before?: number, size?: number): string;
  /** Page size to try again with when a full page fails (the service times out on big pages). */
  readonly retrySize?: number;
}

/** Fetches one JSON document; swapped out in tests. */
export type JsonRequest = (url: string) => Promise<unknown>;

/** The fields of a raw archive item kept in a page (and so in the cache). */
const KEPT_FIELDS: Readonly<Record<ItemKind, readonly string[]>> = {
  post: [
    'id',
    'author',
    'subreddit',
    'created_utc',
    'permalink',
    'score',
    'title',
    'selftext',
    'url',
    'domain',
    'num_comments',
    'over_18',
    'link_flair_text',
    'removed_by_category',
    'is_gallery',
    'post_hint',
    'preview',
    'media_metadata',
    'gallery_data',
    'media',
  ],
  comment: [
    'id',
    'author',
    'subreddit',
    'created_utc',
    'permalink',
    'score',
    'body',
    'link_id',
    'link_title',
  ],
};

/** The archives, in the order they are tried. */
export const SERVICES: readonly ArchiveService[] = [
  {
    name: 'Arctic Shift',
    buildUrl: (kind, username, before, size = ARCHIVE_PAGE_SIZE) => {
      const url = new URL(
        `https://arctic-shift.photon-reddit.com/api/${kind === 'post' ? 'posts' : 'comments'}/search`,
      );
      url.searchParams.set('author', username);
      url.searchParams.set('limit', String(size));
      url.searchParams.set('sort', 'desc');
      url.searchParams.set('meta-app', META_APP);
      if (before !== undefined) url.searchParams.set('before', String(before));
      return url.href;
    },
  },
  {
    name: 'PullPush',
    retrySize: PULLPUSH_RETRY_SIZE,
    buildUrl: (kind, username, before, size = ARCHIVE_PAGE_SIZE) => {
      const url = new URL(
        `https://api.pullpush.io/reddit/search/${kind === 'post' ? 'submission' : 'comment'}/`,
      );
      url.searchParams.set('author', username);
      url.searchParams.set('size', String(size));
      url.searchParams.set('sort', 'desc');
      url.searchParams.set('sort_type', 'created_utc');
      if (before !== undefined) url.searchParams.set('before', String(before));
      return url.href;
    },
  },
];

/**
 * Read a string field, treating anything else as missing.
 * @param raw - A raw archive item.
 * @param key - Field name.
 * @returns The string, or `''`.
 */
function readString(raw: unknown, key: string): string {
  const value = getProp(raw, key);
  return isString(value) ? value : '';
}

/**
 * Read a numeric field (the archives send some numbers as strings).
 * @param raw - A raw archive item.
 * @param key - Field name.
 * @returns The number, or `undefined` when missing or not finite.
 */
function readNumber(raw: unknown, key: string): number | undefined {
  const value = getProp(raw, key);
  if (typeof value !== 'number' && !isString(value)) return undefined;
  const parsed = Number(value);
  return value !== '' && Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * Read the fields posts and comments share.
 * @param raw - A raw archive item.
 * @param prefix - Fullname prefix: `t3` for posts, `t1` for comments.
 * @returns The shared fields (permalink may be empty), or `undefined` without an id or date.
 */
function parseBase(raw: unknown, prefix: 't1' | 't3'): ArchivedBase | undefined {
  const id = readString(raw, 'id');
  const createdUtc = readNumber(raw, 'created_utc');
  if (!id || createdUtc === undefined) return undefined;
  return {
    fullname: `${prefix}_${id}`,
    author: readString(raw, 'author'),
    subreddit: readString(raw, 'subreddit'),
    createdUtc: Math.trunc(createdUtc),
    permalink: readString(raw, 'permalink'),
    score: readNumber(raw, 'score') ?? 0,
  };
}

/**
 * Turn a raw archive post into an {@link ArchivedPost}.
 * @param raw - One element of an archive's `data` array.
 * @returns The post, or `undefined` when it has no id or date.
 * @example
 * ```typescript
 * parsePost({ id: 'abc', created_utc: 1700000000, title: 'Hi', subreddit: 'pics' })?.fullname;
 * // 't3_abc'
 * ```
 */
export function parsePost(raw: unknown): ArchivedPost | undefined {
  const base = parseBase(raw, 't3');
  if (!base) return undefined;
  const id = base.fullname.slice(3);
  const images = extractImages(raw);
  const videoUrl = getProp(getProp(getProp(raw, 'media'), 'reddit_video'), 'fallback_url');
  const flair = readString(raw, 'link_flair_text');
  const removedBy = readString(raw, 'removed_by_category');
  return {
    ...base,
    kind: 'post',
    permalink: base.permalink || `/r/${base.subreddit}/comments/${id}/`,
    title: readString(raw, 'title'),
    selftext: readString(raw, 'selftext'),
    url: readString(raw, 'url'),
    domain: readString(raw, 'domain'),
    numComments: readNumber(raw, 'num_comments') ?? 0,
    over18: getProp(raw, 'over_18') === true,
    expectsMedia:
      images.length > 0 ||
      getProp(raw, 'is_gallery') === true ||
      getProp(raw, 'post_hint') === 'image',
    images,
    ...(flair && { flair }),
    ...(removedBy && { removedBy }),
    ...(isString(videoUrl) && { videoUrl }),
  };
}

/**
 * Turn a raw archive comment into an {@link ArchivedComment}.
 * @param raw - One element of an archive's `data` array.
 * @returns The comment, or `undefined` when it has no id or date.
 * @example
 * ```typescript
 * parseComment({ id: 'xyz', created_utc: 1700000000, body: 'Nice', link_id: 't3_abc' })?.fullname;
 * // 't1_xyz'
 * ```
 */
export function parseComment(raw: unknown): ArchivedComment | undefined {
  const base = parseBase(raw, 't1');
  if (!base) return undefined;
  const id = base.fullname.slice(3);
  const postId = readString(raw, 'link_id').replace(/^t3_/, '');
  const linkTitle = readString(raw, 'link_title');
  return {
    ...base,
    kind: 'comment',
    permalink: base.permalink || `/r/${base.subreddit}/comments/${postId}/_/${id}/`,
    body: readString(raw, 'body'),
    ...(linkTitle && { linkTitle }),
  };
}

/**
 * Parse every usable item of a page.
 * @param kind - What the page holds.
 * @param page - The page.
 * @returns The parsed items, in the page's order; unusable ones are dropped.
 * @example
 * ```typescript
 * parsePage('post', { service: 'PullPush', data: [{ id: 'abc', created_utc: 1 }] }).length; // 1
 * ```
 */
export function parsePage(kind: ItemKind, page: ArchivePage): ArchivedItem[] {
  const items: ArchivedItem[] = [];
  for (const raw of page.data) {
    const item = kind === 'post' ? parsePost(raw) : parseComment(raw);
    if (item) items.push(item);
  }
  return items;
}

/**
 * Copy the fields this script reads out of a raw archive item.
 * @param kind - What the item is.
 * @param raw - One element of an archive's `data` array.
 * @returns The trimmed copy.
 */
function trimItem(kind: ItemKind, raw: Record<string, unknown>): Record<string, unknown> {
  const trimmed: Record<string, unknown> = {};
  for (const key of KEPT_FIELDS[kind]) {
    if (raw[key] != null) trimmed[key] = raw[key];
  }
  return trimmed;
}

/**
 * The `data` array of an archive response.
 * @param body - Parsed response body.
 * @returns The items that are objects.
 * @throws Error when the body has no `data` array (PullPush answers a timeout with `{error}`).
 */
function readData(body: unknown): Array<Record<string, unknown>> {
  const data = getProp(body, 'data');
  if (!Array.isArray(data)) {
    const error = getProp(body, 'error');
    throw new Error(isString(error) ? error : 'Response had no data');
  }
  return data.filter((item) => isRecord(item));
}

/**
 * Ask one service for a page, once more with its smaller page size when the first try fails.
 * @param service - The archive to ask.
 * @param kind - Posts or comments.
 * @param username - The redditor.
 * @param before - Only items older than this (epoch seconds).
 * @param request - Fetches a JSON document.
 * @returns The raw items, or `undefined` when every try failed.
 */
async function requestData(
  service: ArchiveService,
  kind: ItemKind,
  username: string,
  before: number | undefined,
  request: JsonRequest,
): Promise<Array<Record<string, unknown>> | undefined> {
  const sizes = [ARCHIVE_PAGE_SIZE, ...(service.retrySize ? [service.retrySize] : [])];
  for (const size of sizes) {
    try {
      return readData(await request(service.buildUrl(kind, username, before, size)));
    } catch (error) {
      log.warn(`${service.name} failed for ${size} ${kind}s of ${username}`, error);
    }
  }
  return undefined;
}

/**
 * Fetch one page of a redditor's posts or comments, newest first. Services are
 * tried in order; a failing one, or one with nothing on the newest page, falls
 * through to the next.
 * @param kind - Posts or comments.
 * @param username - The redditor.
 * @param before - Only items older than this (epoch seconds); omit for the newest page.
 * @param preferred - Name of the service to try first (the one that served earlier pages).
 * @param request - Fetches a JSON document.
 * @returns The page, trimmed to the fields this script reads.
 * @throws Error when every service fails.
 * @example
 * ```typescript
 * const page = await fetchArchivePage('post', 'spez');
 * const older = await fetchArchivePage('post', 'spez', 1700000000, page.service);
 * ```
 */
export async function fetchArchivePage(
  kind: ItemKind,
  username: string,
  before?: number,
  preferred?: string,
  request: JsonRequest = getJson,
): Promise<ArchivePage> {
  const services = [...SERVICES].sort(
    (a, b) => Number(b.name === preferred) - Number(a.name === preferred),
  );
  let emptyPage: ArchivePage | undefined;
  for (const service of services) {
    const data = await requestData(service, kind, username, before, request);
    if (!data) continue;
    const page: ArchivePage = {
      service: service.name,
      data: data.map((raw) => trimItem(kind, raw)),
    };
    if (data.length > 0) return page;
    emptyPage ??= page;
    // An older page that is empty means the history ended; only the newest page
    // being empty suggests this service never archived the account.
    if (before !== undefined) return page;
  }
  if (emptyPage) return emptyPage;
  throw new Error(`No archive could list ${kind}s of ${username}`);
}
