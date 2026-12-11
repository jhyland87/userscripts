import { isBoolean, onStoredChange, readStored, writeStored } from './storage';

/** An on/off setting cached in memory and persisted in GM storage. */
export interface PersistedFlag {
  /** Load the stored value and start syncing changes made in other tabs. */
  load(): Promise<void>;
  /** The cached value; never touches storage. */
  get(): boolean;
  /** Set, cache and persist the value. Returns the new value. */
  set(value: boolean): boolean;
}

/**
 * Create a boolean setting backed by GM storage, cached so hot paths can read it
 * without a storage call. Needs `GM.getValue`, `GM.setValue` and `GM.addValueChangeListener`.
 *
 * The effective value is the stored one when present, otherwise `defaultValue`.
 * @category Utilities
 * @group Storage
 * @param key - GM storage key.
 * @param defaultValue - Value used until (or unless) one is stored.
 * @returns The flag.
 * @example
 * ```typescript
 * const debug = createPersistedFlag('wishlist-search:debug', false);
 * await debug.load();
 * debug.set(true); // persisted; other tabs pick it up
 * debug.get();     // true
 * ```
 * @source
 */
export function createPersistedFlag(key: string, defaultValue: boolean): PersistedFlag {
  let enabled = defaultValue;
  return {
    load: async (): Promise<void> => {
      enabled = (await readStored(key, isBoolean)) ?? defaultValue;
      onStoredChange(key, isBoolean, (value) => {
        enabled = value ?? defaultValue;
      });
    },
    get: (): boolean => enabled,
    set: (value: boolean): boolean => {
      enabled = value;
      void writeStored(key, value);
      return enabled;
    },
  };
}
