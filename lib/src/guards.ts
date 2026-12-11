/**
 * Type guards and safe property access for untrusted page data (page globals,
 * `__NEXT_DATA__`, API payloads). They stand in for `as` assertions.
 */

/** Any callable, with unknown arguments and result. */
export type UnknownFn = (...args: unknown[]) => unknown;

/**
 * Whether `value` is a non-null object or a function (i.e. can carry properties).
 *
 * @param value - Value to test.
 * @returns `true` for objects and functions, `false` for primitives and `null`.
 * @example
 * ```typescript
 * isObjectLike({}); // true
 * isObjectLike(() => 1); // true
 * isObjectLike(null); // false
 * ```
 * @category Utilities
 * @group Guards
 * @source
 */
export function isObjectLike(value: unknown): value is object {
  return (typeof value === 'object' && value !== null) || typeof value === 'function';
}

/**
 * Whether `value` is a plain keyed object (not `null`, not an array).
 *
 * @param value - Value to test.
 * @returns `true` for non-array, non-null objects.
 * @example
 * ```typescript
 * isRecord({ a: 1 }); // true
 * isRecord([1, 2]); // false
 * ```
 * @category Utilities
 * @group Guards
 * @source
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Whether `value` is a function.
 *
 * @param value - Value to test.
 * @returns `true` when `typeof value === 'function'`.
 * @example
 * ```typescript
 * isFunction(() => 1); // true
 * isFunction('nope'); // false
 * ```
 * @category Utilities
 * @group Guards
 * @source
 */
export function isFunction(value: unknown): value is UnknownFn {
  return typeof value === 'function';
}

/**
 * Whether `value` is a string.
 *
 * @param value - Value to test.
 * @returns `true` when `typeof value === 'string'`.
 * @example
 * ```typescript
 * isString('a'); // true
 * isString(1); // false
 * ```
 * @category Utilities
 * @group Guards
 * @source
 */
export function isString(value: unknown): value is string {
  return typeof value === 'string';
}

/**
 * Read `obj[key]` without throwing when `obj` is not an object, or when the
 * property is a getter that throws.
 *
 * @param obj - Anything; non-objects yield `undefined`.
 * @param key - Property to read.
 * @returns The property value, or `undefined`.
 * @example
 * ```typescript
 * getProp({ a: 1 }, 'a'); // 1
 * getProp(undefined, 'a'); // undefined
 * getProp({ get a() { throw new Error('x'); } }, 'a'); // undefined
 * ```
 * @category Utilities
 * @group Guards
 * @source
 */
export function getProp(obj: unknown, key: PropertyKey): unknown {
  if (!isObjectLike(obj)) return undefined;
  try {
    return Reflect.get(obj, key);
  } catch {
    return undefined;
  }
}

/**
 * Walk a chain of keys, returning `undefined` as soon as a link is missing
 * (the `unknown` equivalent of `a?.b?.c`).
 *
 * @param root - Where to start.
 * @param keys - Keys to follow, in order.
 * @returns The value at the end of the path, or `undefined`.
 * @example
 * ```typescript
 * getPath({ a: { b: 2 } }, 'a', 'b'); // 2
 * getPath({ a: null }, 'a', 'b'); // undefined
 * ```
 * @category Utilities
 * @group Guards
 * @source
 */
export function getPath(root: unknown, ...keys: PropertyKey[]): unknown {
  let current = root;
  for (const key of keys) {
    current = getProp(current, key);
  }
  return current;
}
