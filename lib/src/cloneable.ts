import { getProp, isString } from './guards';

/** Deepest level of nesting kept; anything below becomes a short placeholder. */
const MAX_DEPTH = 5;
/** Most array items / object keys kept per level. */
const MAX_ENTRIES = 100;

const isNodeLike = (value: object): boolean =>
  typeof getProp(value, 'nodeType') === 'number' && typeof getProp(value, 'nodeName') === 'string';

/** `<div#id.class-a.class-b>` for elements, `[#text]` etc. for other nodes. */
const describeNode = (node: object): string => {
  const name = String(getProp(node, 'nodeName'));
  if (getProp(node, 'nodeType') !== 1) return `[${name}]`;

  const id = getProp(node, 'id');
  const className = getProp(node, 'className');
  let text = `<${name.toLowerCase()}`;
  if (isString(id) && id) text += `#${id}`;
  if (isString(className) && className.trim())
    text += `.${className.trim().split(/\s+/).join('.')}`;
  return `${text}>`;
};

/**
 * Turn any value into one that survives structured cloning, which is what
 * `GM_log` needs when the manager passes it between worlds (Violentmonkey throws
 * "Non-cloneable property" for DOM nodes and functions). DOM nodes become short
 * descriptions like `<div#id.cls>`, functions become `[Function name]`, errors
 * become `Name: message`, and objects/arrays are copied with cycles, depth and
 * size limits. Never throws.
 *
 * @param value - Anything.
 * @param depth - Current nesting level (internal).
 * @param seen - Objects already visited, for cycle detection (internal).
 * @returns A cloneable stand-in for `value`.
 * @example
 * ```typescript
 * toCloneable(document.body); // '<body>'
 * toCloneable({ fn() {}, n: 1 }); // { fn: '[Function fn]', n: 1 }
 * ```
 * @category Utilities
 * @group Logging
 * @source
 */
export function toCloneable(
  value: unknown,
  depth = 0,
  seen: WeakSet<object> = new WeakSet(),
): unknown {
  switch (typeof value) {
    case 'string':
    case 'number':
    case 'boolean':
    case 'undefined':
    case 'bigint':
      return value;
    case 'symbol':
      return String(value);
    case 'function':
      return `[Function${value.name ? ` ${value.name}` : ''}]`;
    default:
      break;
  }
  if (typeof value !== 'object' || value === null) return value;

  try {
    if (isNodeLike(value)) return describeNode(value);
    if (getProp(value, 'window') === value) return '[Window]';
    if (seen.has(value)) return '[Circular]';

    if (Array.isArray(value)) {
      if (depth >= MAX_DEPTH) return `[Array(${value.length})]`;
      seen.add(value);
      return value.slice(0, MAX_ENTRIES).map((item) => toCloneable(item, depth + 1, seen));
    }

    // Cross-realm safe (instanceof can fail between a manager's world and the page's).
    const tag = Object.prototype.toString.call(value).slice(8, -1);
    switch (tag) {
      case 'Error':
        return `${String(getProp(value, 'name'))}: ${String(getProp(value, 'message'))}`;
      case 'Date':
      case 'RegExp':
        return String(value);
      case 'Map':
      case 'Set':
        return `[${tag}(${String(getProp(value, 'size'))})]`;
      case 'Object':
        break;
      default:
        return `[${tag}]`;
    }

    if (depth >= MAX_DEPTH) return '[Object]';
    seen.add(value);
    const copy: Record<string, unknown> = {};
    for (const key of Object.keys(value).slice(0, MAX_ENTRIES)) {
      copy[key] = toCloneable(getProp(value, key), depth + 1, seen);
    }
    return copy;
  } catch {
    return '[Unserializable]';
  }
}
