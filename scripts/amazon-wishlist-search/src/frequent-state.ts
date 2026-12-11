import { createPersistedFlag } from '@userscripts/lib/flag';
import { isBoolean, onStoredChange } from '@userscripts/lib/storage';
import { CONFIG, STORAGE_KEYS } from './config';

/**
 * Runtime state for the "Previously selected" feature: whether it's shown at
 * all, and whether the group is collapsed.
 *
 * `enabled` is a preference: a saved value (GM storage) wins over the `CONFIG`
 * default and survives refreshes. `collapsed` lasts only for one popover open,
 * so it comes from `CONFIG` alone and never reaches storage.
 */
const flag = createPersistedFlag(STORAGE_KEYS.frequentEnabled, CONFIG.enableFrequentLists);
// Collapsed state is deliberately *not* stored: see `resetFrequentCollapsed`.
let collapsed: boolean = CONFIG.collapseFrequentLists;

// Notified whenever `enabled` changes, locally or from another tab.
const enabledListeners = new Set<(value: boolean) => void>();
const notifyEnabled = (): void => {
  for (const listener of enabledListeners) listener(flag.get());
};

/**
 * Load the stored feature flag into the cache and keep it in sync with other
 * tabs.
 *
 * @returns Resolves once the stored value (if any) is cached.
 * @example
 * ```typescript
 * await loadFrequentState();
 * isFrequentEnabled(); // false, if it was switched off
 * ```
 * @source src/frequent-state.ts
 */
export const loadFrequentState = async (): Promise<void> => {
  await flag.load();
  // Registered after the flag's own listener, so it sees the updated value.
  onStoredChange(STORAGE_KEYS.frequentEnabled, isBoolean, notifyEnabled);
};

/**
 * Whether the "Previously selected" group is enabled.
 *
 * @returns The cached flag.
 * @example
 * ```typescript
 * isFrequentEnabled(); // true
 * ```
 * @source src/frequent-state.ts
 */
export const isFrequentEnabled = (): boolean => flag.get();

/**
 * Set and persist the feature flag; survives page refreshes.
 *
 * @param value - `true` to show the group.
 * @returns The new state.
 * @example
 * ```typescript
 * setFrequentEnabled(false); // false
 * ```
 * @source src/frequent-state.ts
 */
export const setFrequentEnabled = (value: boolean): boolean => {
  flag.set(value);
  notifyEnabled();
  return flag.get();
};

/**
 * Run `listener` whenever the feature flag changes — from this tab's controls,
 * the console, the menu command, or another tab.
 *
 * @param listener - Receives the new state.
 * @returns Nothing.
 * @example
 * ```typescript
 * onFrequentEnabledChange((on) => log.debug(`frequent lists ${on ? 'on' : 'off'}`));
 * ```
 * @source src/frequent-state.ts
 */
export const onFrequentEnabledChange = (listener: (value: boolean) => void): void => {
  enabledListeners.add(listener);
};

/**
 * Whether the group is collapsed to just its label.
 *
 * Collapsed by default: with several remembered lists the group is tall enough
 * to push the search box below the fold, which defeats the point of the search
 * box being there.
 *
 * @returns `true` when only the label should show.
 * @example
 * ```typescript
 * isFrequentCollapsed(); // true
 * ```
 * @source src/frequent-state.ts
 */
export const isFrequentCollapsed = (): boolean => collapsed;

/**
 * Set the collapsed state for the current popover open.
 *
 * Unlike the feature flag this is not persisted — see `resetFrequentCollapsed`.
 *
 * @param value - `true` to collapse to the label, `false` to expand.
 * @returns The new state.
 * @example
 * ```typescript
 * setFrequentCollapsed(false); // false — the group is expanded
 * ```
 * @source src/frequent-state.ts
 */
export const setFrequentCollapsed = (value: boolean): boolean => {
  collapsed = value;
  return collapsed;
};

/**
 * Restore the default collapsed state. Called once per popover open, so an
 * expansion lasts only for the open it was made in.
 *
 * Expanding is a "let me look at the group right now" action rather than a
 * preference — carried over, it would leave the group filling the popover and
 * the search box pushed down on every later open.
 *
 * @returns The restored state — `CONFIG.collapseFrequentLists`.
 * @example
 * ```typescript
 * resetFrequentCollapsed(); // true — back to just the label
 * ```
 * @source src/frequent-state.ts
 */
export const resetFrequentCollapsed = (): boolean => {
  collapsed = CONFIG.collapseFrequentLists;
  return collapsed;
};
