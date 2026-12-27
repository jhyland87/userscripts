import { readCache, writeCache } from '@userscripts/lib/cache';
import { isRecord } from '@userscripts/lib/guards';
import { type DiffTotals, isDiffTotals } from './diff';

const CACHE_KEY = 'noise-free-diffstat-cache';
const CACHE_MAX = 200;

/** Cached totals for one pull request, commit or compare range. */
export interface StatEntry {
  /** Signature of the noise patterns the totals were counted with. */
  readonly patterns: string;
  readonly totals: DiffTotals;
  /** Head commit the totals were counted at, when known. */
  readonly sha?: string;
  /** Native diffstat text + commit count: the freshness check when no SHA is known. */
  readonly key?: string;
  /** Changed file paths (commit and compare pages). */
  readonly paths?: string[];
}

/**
 * Type guard for a cached entry.
 * @param value - Any parsed value.
 * @returns `true` when `value` has a pattern signature and valid totals.
 */
function isStatEntry(value: unknown): value is StatEntry {
  if (!isRecord(value)) return false;
  const { patterns, totals, sha, key, paths } = value;
  return (
    typeof patterns === 'string' &&
    isDiffTotals(totals) &&
    (sha === undefined || typeof sha === 'string') &&
    (key === undefined || typeof key === 'string') &&
    (paths === undefined || (Array.isArray(paths) && paths.every((p) => typeof p === 'string')))
  );
}

/**
 * Read the cached stats for a diff.
 * @param id - The diff's path, e.g. `/owner/repo/pull/12`.
 * @returns The entry, or `undefined` when nothing valid is cached.
 */
export function readStat(id: string): StatEntry | undefined {
  return readCache(CACHE_KEY, isStatEntry)[id];
}

/**
 * Cache the stats for a diff, evicting the oldest entries.
 * @param id - The diff's path, e.g. `/owner/repo/pull/12`.
 * @param entry - The entry to store.
 */
export function writeStat(id: string, entry: StatEntry): void {
  writeCache(CACHE_KEY, id, entry, isStatEntry, CACHE_MAX);
}

/**
 * Forget every cached stat for this site, so they are counted again.
 * @example
 * ```typescript
 * clearStats(); // readStat('/owner/repo/pull/12') is now undefined
 * ```
 */
export function clearStats(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // Blocked storage holds no cache to clear.
  }
}
