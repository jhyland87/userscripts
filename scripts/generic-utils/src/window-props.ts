import { win } from '@userscripts/lib/env';

/** DevTools Command Line API names, which can show up as globals while the console is open. */
const DEVTOOLS_NAMES: ReadonlySet<string> = new Set([
  '$',
  '$$',
  '$x',
  '$_',
  '$0',
  '$1',
  '$2',
  '$3',
  '$4',
  'clear',
  'copy',
  'debug',
  'undebug',
  'dir',
  'dirxml',
  'inspect',
  'keys',
  'values',
  'table',
  'monitor',
  'unmonitor',
  'monitorEvents',
  'unmonitorEvents',
  'getEventListeners',
  'getAccessibleName',
  'getAccessibleRole',
  'queryObjects',
  'profile',
  'profileEnd',
]);

/** Options for {@link findCustomWindowProps}. */
export interface CustomWindowPropsOptions {
  /** Window to inspect (default: the page window). */
  readonly target?: Window;
}

/**
 * Whether a global looks like a browser built-in (`function x() { [native code] }`)
 * or DevTools helper. Values whose `toString` throws count as custom.
 * @param value - The global's value.
 * @returns `true` for native or console-API values.
 */
function isNativeLooking(value: unknown): boolean {
  if (typeof value !== 'function') return false;
  try {
    const source = Function.prototype.toString.call(value);
    return source.includes('[native code]') || source.includes('Command Line API');
  } catch {
    return false;
  }
}

/**
 * Own property names of a fresh, same-origin window: the browser's built-in
 * globals for this exact browser version. Built from a hidden iframe that is
 * removed again straight away.
 * @returns The built-in names.
 */
function nativeWindowNames(): Set<string> {
  const iframe = document.createElement('iframe');
  iframe.style.display = 'none';
  (document.body ?? document.documentElement).append(iframe);
  try {
    return new Set(iframe.contentWindow ? Object.getOwnPropertyNames(iframe.contentWindow) : []);
  } finally {
    iframe.remove();
  }
}

/**
 * Names of the globals the page (or its scripts) added to `window`, by
 * comparing it with a clean iframe window and dropping anything native-looking.
 * @category Utilities
 * @group Debugging
 * @param options - Which window to inspect.
 * @returns Sorted global names.
 * @example
 * ```typescript
 * findCustomWindowProps(); // ['__NEXT_DATA__', 'dataLayer', 'ga', 'jQuery']
 * ```
 */
export function findCustomWindowProps(options: CustomWindowPropsOptions = {}): string[] {
  const target = options.target ?? win;
  const native = nativeWindowNames();
  return Object.getOwnPropertyNames(target)
    .filter((name) => !native.has(name) && !DEVTOOLS_NAMES.has(name))
    .filter((name) => {
      try {
        return !isNativeLooking(Reflect.get(target, name));
      } catch {
        return true; // A throwing getter is page-defined, not native.
      }
    })
    .sort();
}

/**
 * Like {@link findCustomWindowProps}, but returns each global with its value.
 * @category Utilities
 * @group Debugging
 * @param options - Which window to inspect.
 * @returns Name → value for every custom global (a getter that throws maps to its Error).
 * @example
 * ```typescript
 * findCustomWindowEntries(); // { dataLayer: [...], ga: ƒ }
 * ```
 */
export function findCustomWindowEntries(
  options: CustomWindowPropsOptions = {},
): Record<string, unknown> {
  const target = options.target ?? win;
  const entries: Record<string, unknown> = {};
  for (const name of findCustomWindowProps(options)) {
    try {
      entries[name] = Reflect.get(target, name);
    } catch (error) {
      entries[name] = error;
    }
  }
  return entries;
}
