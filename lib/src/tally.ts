/**
 * Most frequent value in `values`. Ties go to the value seen first.
 *
 * @param values - Values to count.
 * @returns The most common value, or `undefined` when `values` is empty.
 * @example
 * ```typescript
 * mostCommon(['a', 'b', 'b', 'a', 'c']); // 'a'
 * mostCommon([]); // undefined
 * ```
 * @category Utilities
 * @group Collections
 * @source
 */
export function mostCommon(values: Iterable<string>): string | undefined {
  const counts = new Map<string, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  let best: string | undefined;
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}
