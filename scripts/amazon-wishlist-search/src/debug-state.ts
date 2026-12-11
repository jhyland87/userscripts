import { createPersistedFlag } from '@userscripts/lib/flag';
import { CONFIG, STORAGE_KEYS } from './config';

/**
 * Runtime debug state: a value saved from the console (GM storage) wins over
 * the `CONFIG.debug` default. Cached so the logger never touches storage.
 */
const flag = createPersistedFlag(STORAGE_KEYS.debug, CONFIG.debug);

/**
 * Load the stored flag into the cache and keep it in sync with other tabs.
 * Called once at startup, before anything logs at debug level.
 *
 * @returns Resolves once the stored value (if any) is cached.
 * @example
 * ```typescript
 * await loadDebugState();
 * isDebugEnabled(); // true, if it was saved as on
 * ```
 * @source src/debug-state.ts
 */
export const loadDebugState = (): Promise<void> => flag.load();

/**
 * Whether debug logging is on.
 *
 * @returns The cached flag.
 * @example
 * ```typescript
 * isDebugEnabled(); // false
 * ```
 * @source src/debug-state.ts
 */
export const isDebugEnabled = (): boolean => flag.get();

/**
 * Set and persist the debug flag; survives page refreshes.
 *
 * @param value - `true` to enable debug logging.
 * @returns The new state.
 * @example
 * ```typescript
 * setDebugEnabled(true); // true
 * ```
 * @source src/debug-state.ts
 */
export const setDebugEnabled = (value: boolean): boolean => flag.set(value);
