import { getProp, isRecord, isString } from '@userscripts/lib/guards';
import { MAX_IMAGE_WIDTH } from './config';
import { headStatus } from './http';

/** One image of a post, as two sizes of the same file. */
export interface PostImage {
  /** Smallest size; loaded first to learn whether the image still exists. */
  readonly probeUrl: string;
  /** Size shown in the feed. */
  readonly url: string;
}

/** Resolves `true` when the image at `url` loads; swapped out in tests. */
export type ImageProbe = (url: string) => Promise<boolean>;

/** One size of an image, normalized from Reddit's two spellings. */
interface SizedUrl {
  readonly url: string;
  readonly width: number;
}

/** Hosts Reddit serves post images from (covered by `@connect redd.it`). */
const REDDIT_MEDIA_HOST = /^https:\/\/(?:[a-z0-9-]+\.)?redd\.it\//i;
/** Statuses that mean the image no longer exists. */
const GONE_STATUSES: ReadonlySet<number> = new Set([403, 404, 410]);
const IMAGE_URL = /^https?:\/\/[^?#]+\.(?:jpe?g|png|gif|webp)(?:[?#]|$)/i;

/**
 * Undo the HTML escaping Reddit's API applies to URLs.
 * @param url - A URL as found in an API response.
 * @returns The usable URL.
 * @example
 * ```typescript
 * decodeUrl('https://preview.redd.it/a.jpg?width=108&amp;s=1'); // '…?width=108&s=1'
 * ```
 */
export function decodeUrl(url: string): string {
  return url.replace(/&amp;/g, '&');
}

/**
 * Read one size entry: `{u, x}` in `media_metadata`, `{url, width}` in `preview`.
 * @param entry - A size entry.
 * @returns The normalized entry, or `undefined` when it has no URL.
 */
function readSize(entry: unknown): SizedUrl | undefined {
  const url = getProp(entry, 'u') ?? getProp(entry, 'url') ?? getProp(entry, 'gif');
  const width = getProp(entry, 'x') ?? getProp(entry, 'width');
  if (!isString(url)) return undefined;
  return { url: decodeUrl(url), width: typeof width === 'number' ? width : 0 };
}

/**
 * Build a {@link PostImage} from the sizes Reddit lists for one image.
 * @param previews - The resized copies.
 * @param source - The original.
 * @returns The image, or `undefined` when no size has a URL.
 */
function pickSizes(previews: unknown, source: unknown): PostImage | undefined {
  const sizes: SizedUrl[] = [];
  for (const entry of Array.isArray(previews) ? previews : []) {
    const size = readSize(entry);
    if (size) sizes.push(size);
  }
  sizes.sort((a, b) => a.width - b.width);
  const original = readSize(source);
  const smallest = sizes[0] ?? original;
  if (!smallest) return undefined;
  const shown = sizes.filter((size) => size.width <= MAX_IMAGE_WIDTH).at(-1) ?? original;
  return { probeUrl: smallest.url, url: (shown ?? smallest).url };
}

/**
 * The gallery's images, in the order the author arranged them.
 * @param raw - A raw archive post.
 * @returns One entry per image that Reddit still lists as valid.
 */
function extractGalleryImages(raw: unknown): PostImage[] {
  const metadata = getProp(raw, 'media_metadata');
  if (!isRecord(metadata)) return [];
  const items = getProp(getProp(raw, 'gallery_data'), 'items');
  const ordered = Array.isArray(items) ? items.map((item) => getProp(item, 'media_id')) : [];
  const ids = ordered.length > 0 ? ordered.filter(isString) : Object.keys(metadata);
  const images: PostImage[] = [];
  for (const id of ids) {
    const entry = metadata[id];
    if (getProp(entry, 'status') !== 'valid') continue;
    const image = pickSizes(getProp(entry, 'p'), getProp(entry, 's'));
    if (image) images.push(image);
  }
  return images;
}

/**
 * Every image a raw archive post carries: its gallery, else its preview, else
 * the image it links to.
 * @param raw - One element of an archive's `data` array.
 * @returns The images; empty for text, link and video posts.
 * @example
 * ```typescript
 * extractImages({ url: 'https://i.redd.it/abc.png' });
 * // [{ probeUrl: 'https://i.redd.it/abc.png', url: 'https://i.redd.it/abc.png' }]
 * ```
 */
export function extractImages(raw: unknown): PostImage[] {
  const gallery = extractGalleryImages(raw);
  if (gallery.length > 0) return gallery;
  if (isRecord(getProp(raw, 'media'))) return [];

  const previews = getProp(getProp(raw, 'preview'), 'images');
  const first: unknown = Array.isArray(previews) ? previews[0] : undefined;
  const preview = pickSizes(getProp(first, 'resolutions'), getProp(first, 'source'));
  if (preview) return [preview];

  const url = getProp(raw, 'url');
  if (!isString(url) || !IMAGE_URL.test(url)) return [];
  return [{ probeUrl: decodeUrl(url), url: decodeUrl(url) }];
}

/**
 * Check whether an image loads in an `<img>`. Used for hosts other than Reddit's,
 * which this script may not request directly.
 * @param url - Image URL.
 * @returns `true` once it loads, `false` when it errors.
 */
function loadsAsImage(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    image.referrerPolicy = 'no-referrer';
    image.src = url;
  });
}

/**
 * Check whether an image still exists. Reddit answers a deleted image with a
 * 404 that still carries a picture ("…it was probably deleted"), which an
 * `<img>` shows as if it had loaded, so Reddit's hosts are asked for the status.
 * @param url - Image URL.
 * @param requestStatus - Fetches the HTTP status of a URL.
 * @returns `false` when the image is gone; `true` when it exists or the check itself failed.
 * @example
 * ```typescript
 * await probeImage('https://preview.redd.it/gone.jpg?width=108'); // false
 * ```
 */
export async function probeImage(
  url: string,
  requestStatus: (url: string) => Promise<number> = headStatus,
): Promise<boolean> {
  if (!REDDIT_MEDIA_HOST.test(url)) return loadsAsImage(url);
  try {
    return !GONE_STATUSES.has(await requestStatus(url));
  } catch {
    // A failed check says nothing about the image; let the feed try to show it.
    return true;
  }
}

/**
 * The images of a post that still load. Only each image's smallest size is
 * tried: when that is gone, its other sizes are too.
 * @param images - The post's images.
 * @param probe - Checks one URL.
 * @returns The images whose probe succeeded, in order.
 * @example
 * ```typescript
 * const live = await findLiveImages(post.images);
 * ```
 */
export async function findLiveImages(
  images: readonly PostImage[],
  probe: ImageProbe = probeImage,
): Promise<PostImage[]> {
  const results = await Promise.all(images.map((image) => probe(image.probeUrl)));
  return images.filter((_image, index) => results[index]);
}
