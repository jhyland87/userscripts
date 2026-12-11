import { isString } from '@userscripts/lib/guards';
import { isBoolean, readStored, writeStored } from '@userscripts/lib/storage';
import { GM } from 'vite-plugin-monkey/dist/client';
import { STORAGE_KEYS } from './config';

/** The user's stored choices, read once per page load. */
export interface Settings {
  /** Anthropic API key; empty means "use the claude.ai login". */
  readonly apiKey: string;
  /** API model ID; empty means "latest Sonnet". */
  readonly model: string;
  /** Leave each search as a chat in claude.ai history (login mode only). */
  readonly keepChats: boolean;
}

/**
 * Read the stored settings.
 * @returns The settings, with defaults for anything unset.
 * @example
 * ```typescript
 * const settings = await loadSettings(); // { apiKey: '', model: '', keepChats: false }
 * ```
 */
export async function loadSettings(): Promise<Settings> {
  const [apiKey, model, keepChats] = await Promise.all([
    readStored(STORAGE_KEYS.apiKey, isString),
    readStored(STORAGE_KEYS.model, isString),
    readStored(STORAGE_KEYS.keepChats, isBoolean),
  ]);
  return { apiKey: apiKey ?? '', model: model ?? '', keepChats: keepChats ?? false };
}

/**
 * Ask for a new text setting, store it and reload so it takes effect.
 * @param key - Storage key to write.
 * @param message - Prompt text.
 * @param current - Value the prompt starts with.
 * @returns Resolves once stored; does nothing when the prompt is cancelled.
 */
async function promptAndStore(key: string, message: string, current: string): Promise<void> {
  const value = window.prompt(message, current);
  if (value === null) return;
  await writeStored(key, value.trim());
  location.reload();
}

/**
 * Flip "keep searches in claude.ai history" and reload.
 * @param settings - The current settings.
 * @returns Resolves once stored.
 */
async function toggleKeepChats(settings: Settings): Promise<void> {
  await writeStored(STORAGE_KEYS.keepChats, !settings.keepChats);
  location.reload();
}

/**
 * Add the script's entries to the userscript manager's menu. The model entry
 * shows with an API key, the history toggle without one.
 * @param settings - The current settings, shown in the captions.
 * @returns Resolves once the commands are registered.
 * @example
 * ```typescript
 * await registerMenu(await loadSettings());
 * ```
 */
export async function registerMenu(settings: Settings): Promise<void> {
  const { apiKey, model, keepChats } = settings;
  await GM.registerMenuCommand(
    `Anthropic API key: ${apiKey ? 'set' : 'not set (using claude.ai login)'}`,
    () => {
      void promptAndStore(
        STORAGE_KEYS.apiKey,
        'Anthropic API key (leave blank to use your claude.ai login instead):',
        apiKey,
      );
    },
  );
  if (!apiKey) {
    await GM.registerMenuCommand(
      `Keep searches in claude.ai history: ${keepChats ? 'ON' : 'OFF'}`,
      () => {
        void toggleKeepChats(settings);
      },
    );
    return;
  }
  await GM.registerMenuCommand(`API model: ${model || 'latest Sonnet (auto)'}`, () => {
    void promptAndStore(
      STORAGE_KEYS.model,
      'Model ID (leave blank to use the latest Sonnet automatically):',
      model,
    );
  });
}
