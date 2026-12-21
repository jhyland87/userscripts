import { isBoolean, readStored, writeStored } from '@userscripts/lib/storage';
import { GM } from 'vite-plugin-monkey/dist/client';
import { clearCache } from './cache';
import { STORAGE_KEYS } from './config';

/** The user's stored choices, read once per page load. */
export interface Settings {
  /** Restore posts missing from the profile. */
  readonly posts: boolean;
  /** Restore comments missing from the profile. */
  readonly comments: boolean;
  /** Reuse archive responses for a while instead of asking again. */
  readonly cache: boolean;
  /** Leave out image posts when none of their images still load. */
  readonly hideBrokenMedia: boolean;
}

/** Menu caption for each on/off setting. */
const TOGGLES: ReadonlyArray<readonly [keyof Settings, string]> = [
  ['posts', 'Restore hidden posts'],
  ['comments', 'Restore hidden comments'],
  ['cache', 'Cache archive responses'],
  ['hideBrokenMedia', 'Skip posts whose images are gone'],
];

/**
 * Read the stored settings.
 * @returns The settings, with defaults for anything unset.
 * @example
 * ```typescript
 * await loadSettings(); // { posts: true, comments: true, cache: true, hideBrokenMedia: false }
 * ```
 */
export async function loadSettings(): Promise<Settings> {
  const [posts, comments, cache, hideBrokenMedia] = await Promise.all([
    readStored(STORAGE_KEYS.posts, isBoolean),
    readStored(STORAGE_KEYS.comments, isBoolean),
    readStored(STORAGE_KEYS.cache, isBoolean),
    readStored(STORAGE_KEYS.hideBrokenMedia, isBoolean),
  ]);
  return {
    posts: posts ?? true,
    comments: comments ?? true,
    cache: cache ?? true,
    hideBrokenMedia: hideBrokenMedia ?? false,
  };
}

/**
 * Flip an on/off setting and reload so it takes effect.
 * @param key - Storage key to write.
 * @param current - The value it has now.
 * @returns Resolves once stored.
 */
async function toggleAndStore(key: string, current: boolean): Promise<void> {
  await writeStored(key, !current);
  location.reload();
}

/**
 * Add the script's entries to the userscript manager's menu: one toggle per
 * setting, plus a command that empties the cache.
 * @param settings - The current settings, shown in the captions.
 * @returns Resolves once the commands are registered.
 * @example
 * ```typescript
 * await registerMenu(await loadSettings());
 * ```
 */
export async function registerMenu(settings: Settings): Promise<void> {
  for (const [name, caption] of TOGGLES) {
    const current = settings[name];
    await GM.registerMenuCommand(`${caption}: ${current ? 'ON' : 'OFF'}`, () => {
      void toggleAndStore(STORAGE_KEYS[name], current);
    });
  }
  await GM.registerMenuCommand('Clear cached archive responses', () => {
    void clearCache();
  });
}
