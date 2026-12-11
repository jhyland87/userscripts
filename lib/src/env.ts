/** Provided by the userscript manager when `@grant unsafeWindow` is set. */
declare const unsafeWindow: (Window & typeof globalThis) | undefined;

/**
 * The real page window. With `@grant unsafeWindow` the bare `window` is a
 * sandbox proxy, so anything reading page globals (`__NEXT_DATA__`, ...) or
 * patching page prototypes must go through this. Falls back to `window` when
 * the userscript manager provides no `unsafeWindow` (e.g. under test).
 *
 * Reads `globalThis.window` rather than `window` so that importing this module
 * in Node (when `vite.config.ts` loads the site registry) doesn't throw.
 *
 * @category Utilities
 * @group Environment
 * @source
 */
export const win: Window & typeof globalThis =
  typeof unsafeWindow === 'undefined' ? globalThis.window : unsafeWindow;
