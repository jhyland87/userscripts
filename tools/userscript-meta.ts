/**
 * Parse a userscript's `==UserScript==` block. Used by the release tooling and
 * by each package's metadata test.
 * @module
 */

/**
 * Parse a metadata block into key → values (a key such as `@match` can repeat).
 * @param script - Built userscript text.
 * @returns Every value for every key, in order.
 * @example
 * ```typescript
 * parseMetadata('// ==UserScript==\n// @match a\n// @match b\n// ==/UserScript==');
 * // Map { 'match' => ['a', 'b'] }
 * ```
 */
export function parseMetadata(script: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const block = /==UserScript==([\s\S]*?)==\/UserScript==/.exec(script);
  if (!block?.[1]) return map;
  for (const line of block[1].split('\n')) {
    const entry = /^\s*\/\/\s*@(\S+)(?:\s+(.*?))?\s*$/.exec(line);
    if (!entry?.[1]) continue;
    const values = map.get(entry[1]) ?? [];
    values.push(entry[2] ?? '');
    map.set(entry[1], values);
  }
  return map;
}

/**
 * The first value of a metadata key.
 * @param meta - From {@link parseMetadata}.
 * @param key - Key without the `@`.
 * @returns The value, or `undefined`.
 */
export function metaValue(
  meta: ReadonlyMap<string, readonly string[]>,
  key: string,
): string | undefined {
  return meta.get(key)?.[0];
}
