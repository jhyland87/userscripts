import { createPersistedFlag } from '@userscripts/lib/flag';
import { CONFIG, STORAGE_KEYS } from './config';

/**
 * Runtime on/off state for regex search mode, toggled from the icon inside the
 * search input. A toggled value (GM storage) wins over `CONFIG.regexSearchDefault`.
 */
const flag = createPersistedFlag(STORAGE_KEYS.regexEnabled, CONFIG.regexSearchDefault);

/**
 * Load the stored flag into the cache and keep it in sync with other tabs.
 *
 * @returns Resolves once the stored value (if any) is cached.
 * @example
 * ```typescript
 * await loadRegexState();
 * isRegexEnabled(); // true, if it was toggled on
 * ```
 * @source src/regex-state.ts
 */
export const loadRegexState = (): Promise<void> => flag.load();

/**
 * Whether regex search mode is on.
 *
 * @returns The cached flag.
 * @example
 * ```typescript
 * isRegexEnabled(); // false
 * ```
 * @source src/regex-state.ts
 */
export const isRegexEnabled = (): boolean => flag.get();

/**
 * Set and persist the regex-mode flag; survives page refreshes.
 *
 * @param value - `true` to enable regex mode.
 * @returns The new state.
 * @example
 * ```typescript
 * setRegexEnabled(true); // true
 * ```
 * @source src/regex-state.ts
 */
export const setRegexEnabled = (value: boolean): boolean => flag.set(value);
