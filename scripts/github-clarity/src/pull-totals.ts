import { getPath, isRecord } from '@userscripts/lib/guards';
import { countDiff, type DiffTotals } from './diff';
import { fetchDiff } from './fetch-diff';
import { isNoise } from './noise';

// Set once a host answers the changes route with something other than the JSON
// summary (classic pages, older Enterprise Server), so it is not asked again.
let summaryUnsupported = false;

/**
 * Add up per-file line counts as GitHub's changes route reports them.
 * @param summaries - The route's `diffSummaries` value.
 * @returns The totals, or `undefined` when the value is not a list of file summaries.
 * @example
 * ```typescript
 * totalsFromSummaries([{ path: 'a.md', linesAdded: 2, linesDeleted: 1 }]);
 * // { code: { add: 0, del: 0, files: 0 }, noise: { add: 2, del: 1, files: 1 } }
 * totalsFromSummaries('nope'); // undefined
 * ```
 */
export function totalsFromSummaries(summaries: unknown): DiffTotals | undefined {
  if (!Array.isArray(summaries)) return undefined;
  const totals: DiffTotals = {
    code: { add: 0, del: 0, files: 0 },
    noise: { add: 0, del: 0, files: 0 },
  };
  for (const summary of summaries) {
    if (!isRecord(summary)) return undefined;
    const { path, linesAdded, linesDeleted } = summary;
    if (typeof path !== 'string') return undefined;
    if (typeof linesAdded !== 'number' || typeof linesDeleted !== 'number') return undefined;
    const bucket = isNoise(path) ? totals.noise : totals.code;
    bucket.add += linesAdded;
    bucket.del += linesDeleted;
    bucket.files++;
  }
  return totals;
}

/**
 * Ask GitHub's React changes route for a pull request's per-file line counts.
 * It is served by the site itself and is far smaller than the diff, but it is
 * an internal format, so anything unexpected yields `undefined`.
 * @param base - `/owner/repo/pull/N`.
 * @returns The totals, or `undefined` when the route is unavailable.
 */
async function fetchSummaryTotals(base: string): Promise<DiffTotals | undefined> {
  if (summaryUnsupported) return undefined;
  try {
    const response = await fetch(`${base}/changes`, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    const isJson = response.headers.get('content-type')?.includes('json') ?? false;
    const data: unknown = response.ok && isJson ? await response.json() : undefined;
    const totals = totalsFromSummaries(
      getPath(data, 'payload', 'pullRequestsChangesRoute', 'diffSummaries'),
    );
    if (!totals) summaryUnsupported = true;
    return totals;
  } catch {
    // A network hiccup says nothing about support; just use the diff this time.
    return undefined;
  }
}

/**
 * Count a pull request's added and deleted lines, split into code and noise.
 * Uses GitHub's own per-file summary where the site offers it, and otherwise
 * downloads and counts the pull request's `.diff`.
 * @param base - `/owner/repo/pull/N`.
 * @returns The totals.
 * @throws Error when neither source can be loaded.
 * @example
 * ```typescript
 * const { code, noise } = await fetchPullTotals('/owner/repo/pull/12');
 * ```
 */
export async function fetchPullTotals(base: string): Promise<DiffTotals> {
  return (await fetchSummaryTotals(base)) ?? countDiff(await fetchDiff(base), isNoise).totals;
}
