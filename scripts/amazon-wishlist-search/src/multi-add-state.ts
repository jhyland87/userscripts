import { createPersistedFlag } from '@userscripts/lib/flag';
import { unsafeWindow } from 'vite-plugin-monkey/dist/client';
import { CONFIG, STORAGE_KEYS } from './config';

/**
 * Runtime on/off state for adding items in place. A saved value (GM storage)
 * wins over `CONFIG.enableMultiAdd`.
 *
 * Turning this off restores Amazon's stock behaviour exactly: the click is left
 * alone, the confirmation modal opens, and the popover closes.
 */
const flag = createPersistedFlag(STORAGE_KEYS.multiAddEnabled, CONFIG.enableMultiAdd);

/**
 * Load the stored flag into the cache and keep it in sync with other tabs.
 *
 * @returns Resolves once the stored value (if any) is cached.
 * @example
 * ```typescript
 * await loadMultiAddState();
 * isMultiAddEnabled(); // false, if it was switched off
 * ```
 * @source src/multi-add-state.ts
 */
export const loadMultiAddState = (): Promise<void> => flag.load();

/**
 * Whether row clicks are intercepted and added in place.
 *
 * @returns `true` when the feature is on.
 * @example
 * ```typescript
 * isMultiAddEnabled(); // true
 * ```
 * @source src/multi-add-state.ts
 */
export const isMultiAddEnabled = (): boolean => flag.get();

/**
 * Set and persist the feature flag; survives page refreshes.
 *
 * @param value - `true` to add in place, `false` to defer to Amazon.
 * @returns The new state.
 * @example
 * ```typescript
 * setMultiAddEnabled(false); // false, Amazon's modal is back
 * ```
 * @source src/multi-add-state.ts
 */
export const setMultiAddEnabled = (value: boolean): boolean => flag.set(value);

/**
 * Expose `window.wishlistSearchMultiAdd(true|false)` — the console switch for
 * this feature. Called with no argument it just reports the current state.
 *
 * Takes effect on the next click; there's no need to reopen the popover,
 * because the interceptor checks the flag per click rather than at attach time.
 *
 * @returns Nothing.
 * @example
 * ```typescript
 * installMultiAddHelper();
 * window.wishlistSearchMultiAdd(false); // false
 * ```
 * @source src/multi-add-state.ts
 */
export const installMultiAddHelper = (): void => {
  unsafeWindow.wishlistSearchMultiAdd = (value?: boolean): boolean => {
    if (typeof value === 'boolean') setMultiAddEnabled(value);
    return isMultiAddEnabled();
  };
};
