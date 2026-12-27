import { isRecord } from './guards';

/**
 * A small keyed cache kept as one JSON object in `localStorage`, so it is
 * private to the page's origin and readable synchronously.
 */

/**
 * Read every valid entry of a `localStorage` cache.
 *
 * @param storageKey - The `localStorage` key holding the cache.
 * @param guard - Type guard an entry must satisfy; other entries are dropped.
 * @returns The entries by id, oldest first; empty when missing or unreadable.
 * @example
 * ```typescript
 * // localStorage: {'sizes': '{"a":1,"b":"oops"}'}
 * readCache('sizes', (v): v is number => typeof v === 'number'); // { a: 1 }
 * ```
 * @category Utilities
 * @group Storage
 * @source
 */
export function readCache<T>(
  storageKey: string,
  guard: (value: unknown) => value is T,
): Record<string, T> {
  const entries: Record<string, T> = {};
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (!isRecord(parsed)) return entries;
    for (const [id, entry] of Object.entries(parsed)) {
      if (guard(entry)) entries[id] = entry;
    }
  } catch {
    // Blocked storage or corrupt JSON: behave as an empty cache.
  }
  return entries;
}

/**
 * Add or replace one cache entry, making it the newest, and evict the oldest
 * entries beyond `max`. A failed write (blocked or full storage) is ignored.
 *
 * @param storageKey - The `localStorage` key holding the cache.
 * @param id - The entry's id within the cache.
 * @param entry - The JSON-serializable entry to store.
 * @param guard - Type guard for existing entries; invalid ones are dropped.
 * @param max - How many entries to keep (default 200).
 * @returns Nothing.
 * @example
 * ```typescript
 * const isNumber = (v: unknown): v is number => typeof v === 'number';
 * writeCache('sizes', 'a', 1, isNumber, 2);
 * writeCache('sizes', 'b', 2, isNumber, 2);
 * writeCache('sizes', 'c', 3, isNumber, 2); // 'a' is evicted
 * ```
 * @category Utilities
 * @group Storage
 * @source
 */
export function writeCache<T>(
  storageKey: string,
  id: string,
  entry: T,
  guard: (value: unknown) => value is T,
  max = 200,
): void {
  const cache = readCache(storageKey, guard);
  // Re-inserting moves the id to the end, which is the newest position.
  delete cache[id];
  cache[id] = entry;
  const ids = Object.keys(cache);
  for (const stale of ids.slice(0, Math.max(0, ids.length - max))) {
    delete cache[stale];
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify(cache));
  } catch {
    // Blocked or full storage: the cache is only an optimization.
  }
}
