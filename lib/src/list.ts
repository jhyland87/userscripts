/** Sorted JSON form of each item, so order no longer matters. */
function sortedKeys(list: readonly unknown[]): string[] {
  return list.map((item) => JSON.stringify(item) ?? 'undefined').sort();
}

/**
 * Whether two lists hold the same items, ignoring order. Items are compared by
 * their JSON form, and duplicates count (`[1, 1]` is not `[1]`).
 *
 * @param a - First list; anything that is not an array never matches.
 * @param b - Second list; anything that is not an array never matches.
 * @returns `true` when both are arrays with the same items in any order.
 * @example
 * ```typescript
 * sameList(['a', 'b'], ['b', 'a']); // true
 * sameList(['a', 'a'], ['a']); // false
 * sameList(['a'], undefined); // false
 * ```
 * @category Utilities
 * @group Collections
 * @source
 */
export function sameList(a: unknown, b: unknown): boolean {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  const left = sortedKeys(a);
  const right = sortedKeys(b);
  return left.every((key, index) => key === right[index]);
}
