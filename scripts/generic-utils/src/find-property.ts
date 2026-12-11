/** A key to look for: an exact name, a pattern, or a list of either. */
export type PropertyTarget = string | RegExp | ReadonlyArray<string | RegExp>;

/** One match: a JS accessor path from the root, and the value found there. */
export interface PropertyMatch {
  readonly property: string;
  readonly value: unknown;
}

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/**
 * Turn the target into one predicate. RegExps are cloned without the `g`/`y`
 * flags, since a stateful `lastIndex` would make `test` skip keys.
 * @param target - What to match.
 * @returns `true` for a matching key.
 */
function toMatcher(target: PropertyTarget): (key: string) => boolean {
  const targets: ReadonlyArray<string | RegExp> = Array.isArray(target) ? target : [target];
  const predicates = targets.map((item): ((key: string) => boolean) => {
    if (typeof item === 'string') return (key) => key === item;
    const pattern = new RegExp(item.source, item.flags.replace(/[gy]/g, ''));
    return (key) => pattern.test(key);
  });
  return (key) => predicates.some((predicate) => predicate(key));
}

/**
 * One accessor segment: `[0]` for array indices, `.key` for identifiers, and
 * `["key"]` (with quotes and backslashes escaped) for anything else.
 * @param key - The own key.
 * @param isArrayIndex - Whether the parent is an array.
 * @returns The segment.
 */
function formatKey(key: string, isArrayIndex: boolean): string {
  if (isArrayIndex) return `[${key}]`;
  return IDENTIFIER.test(key) ? `.${key}` : `[${JSON.stringify(key)}]`;
}

/**
 * Recursively search an object (or array) for properties whose key matches
 * `target`, returning the accessor path and value of each match.
 *
 * Walks own enumerable keys depth-first, reporting a parent before its
 * children. Circular references and throwing getters are skipped safely.
 * @category Utilities
 * @group Debugging
 * @param root - The object or array to search.
 * @param target - A key name, a RegExp, or a list of either.
 * @param findAll - `false` (default): stop at the first match. `true`: collect every match.
 * @returns The first match or `null`; with `findAll`, an array of every match.
 * @example
 * ```typescript
 * const data = { users: [{ contact: { email: 'bob@x.com' } }, { contact: { email: 'bill@x.com' } }] };
 * findProperty(data, 'email');
 * // { property: 'users[0].contact.email', value: 'bob@x.com' }
 * findProperty(data, /^e/, true).map((m) => m.property);
 * // ['users[0].contact.email', 'users[1].contact.email']
 * findProperty({ 'weird key': { id: 1 } }, 'id');
 * // { property: '["weird key"].id', value: 1 }
 * findProperty(data, 'phone'); // null
 * ```
 */
export function findProperty(root: unknown, target: PropertyTarget, findAll: true): PropertyMatch[];
export function findProperty(
  root: unknown,
  target: PropertyTarget,
  findAll?: false,
): PropertyMatch | null;
export function findProperty(
  root: unknown,
  target: PropertyTarget,
  findAll?: boolean,
): PropertyMatch | PropertyMatch[] | null;
export function findProperty(
  root: unknown,
  target: PropertyTarget,
  findAll = false,
): PropertyMatch | PropertyMatch[] | null {
  const matches = toMatcher(target);
  const seen = new WeakSet<object>();
  const results: PropertyMatch[] = [];

  // Returns true once the search should stop (first match found, findAll off).
  const walk = (node: unknown, path: string): boolean => {
    if (node === null || typeof node !== 'object') return false;
    if (seen.has(node)) return false;
    seen.add(node);
    const isArray = Array.isArray(node);

    for (const key of Object.keys(node)) {
      const segment = formatKey(key, isArray);
      const here = path ? `${path}${segment}` : segment.replace(/^\./, '');
      let value: unknown;
      try {
        value = Reflect.get(node, key);
      } catch {
        continue; // A throwing getter must not end the whole walk.
      }
      if (matches(key)) {
        results.push({ property: here, value });
        if (!findAll) return true;
      }
      if (walk(value, here)) return true;
    }
    return false;
  };

  walk(root, '');
  return findAll ? results : (results[0] ?? null);
}
