import { getProp, isRecord, isString } from '@userscripts/lib/guards';
import { deleteStored, readStored, writeStored } from '@userscripts/lib/storage';
import { GM } from 'vite-plugin-monkey/dist/client';
import type { ArchivePage, ItemKind } from './archive';
import { CACHE_PREFIX, CACHE_TTL_MS } from './config';

/** One cached archive page, as kept in GM storage. */
interface CacheEntry {
  /** When it was stored (ms since the epoch). */
  readonly time: number;
  readonly page: ArchivePage;
}

/**
 * Type guard for a stored cache entry.
 * @param value - Any stored value.
 * @returns `true` when it has the shape of a {@link CacheEntry}.
 */
function isCacheEntry(value: unknown): value is CacheEntry {
  const page = getProp(value, 'page');
  return (
    typeof getProp(value, 'time') === 'number' &&
    isString(getProp(page, 'service')) &&
    isRecordArray(getProp(page, 'data'))
  );
}

/**
 * Type guard for an array of plain objects.
 * @param value - Any value.
 * @returns `true` when every element is a record.
 */
function isRecordArray(value: unknown): value is Array<Record<string, unknown>> {
  return Array.isArray(value) && value.every((item) => isRecord(item));
}

/**
 * Storage key of one archive page.
 * @param kind - Posts or comments.
 * @param username - The redditor.
 * @param before - The page's cursor; omitted for the newest page.
 * @returns The GM storage key.
 * @example
 * ```typescript
 * cacheKey('post', 'Spez', 1700000000); // 'cache:post:spez:1700000000'
 * ```
 */
export function cacheKey(kind: ItemKind, username: string, before?: number): string {
  return `${CACHE_PREFIX}${kind}:${username.toLowerCase()}:${before ?? ''}`;
}

/**
 * Read a cached page that is still fresh.
 * @param key - Key from {@link cacheKey}.
 * @param now - Current time in ms.
 * @returns The page, or `undefined` when missing or older than the TTL.
 * @example
 * ```typescript
 * const page = await readCache(cacheKey('post', 'spez'));
 * ```
 */
export async function readCache(key: string, now = Date.now()): Promise<ArchivePage | undefined> {
  const entry = await readStored(key, isCacheEntry);
  if (!entry || now - entry.time > CACHE_TTL_MS) return undefined;
  return entry.page;
}

/**
 * Store a page under `key`.
 * @param key - Key from {@link cacheKey}.
 * @param page - The page to keep.
 * @param now - Current time in ms.
 * @returns Resolves once written.
 * @example
 * ```typescript
 * await writeCache(cacheKey('post', 'spez'), page);
 * ```
 */
export async function writeCache(key: string, page: ArchivePage, now = Date.now()): Promise<void> {
  const entry: CacheEntry = { time: now, page };
  await writeStored(key, entry);
}

/**
 * Delete cached pages.
 * @param onlyExpired - Keep entries that are still fresh.
 * @param now - Current time in ms.
 * @returns The number of entries removed.
 * @example
 * ```typescript
 * await clearCache(); // everything
 * await clearCache(true); // only stale entries
 * ```
 */
export async function clearCache(onlyExpired = false, now = Date.now()): Promise<number> {
  const keys = (await GM.listValues()).filter((key) => key.startsWith(CACHE_PREFIX));
  let removed = 0;
  for (const key of keys) {
    if (onlyExpired && (await readCache(key, now))) continue;
    await deleteStored(key);
    removed += 1;
  }
  return removed;
}
