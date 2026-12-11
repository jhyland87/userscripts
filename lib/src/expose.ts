import { win } from './env';

/**
 * Install a value on the real page window (through `unsafeWindow` when granted),
 * so it can be called from the DevTools console.
 * @category Utilities
 * @group Environment
 * @param name - The global name.
 * @param value - The function or value to expose.
 * @returns Nothing.
 * @example
 * ```typescript
 * exposeGlobal('findProperty', findProperty);
 * // DevTools: findProperty(window, 'token')
 * ```
 * @source
 */
export function exposeGlobal(name: string, value: unknown): void {
  Reflect.set(win, name, value);
}

/**
 * Install several values on the page window at once.
 * @category Utilities
 * @group Environment
 * @param values - Global name to value.
 * @returns Nothing.
 * @example
 * ```typescript
 * exposeGlobals({ findProperty, findCustomWindowProps });
 * ```
 * @source
 */
export function exposeGlobals(values: Readonly<Record<string, unknown>>): void {
  for (const [name, value] of Object.entries(values)) exposeGlobal(name, value);
}
