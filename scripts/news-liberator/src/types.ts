/**
 * A news site handled by the userscript.
 *
 * Every file in `src/sites/` exports one of these as `site`. The build reads
 * `matches` to generate the `@match` lines of the userscript header, and the
 * runtime runs the site whose `matches` fit the current URL.
 *
 * @category Core
 * @group Types
 */
export interface Site {
  /** Short unique id, used in log output. Must equal the module's file name. */
  readonly name: string;
  /** Userscript `@match` patterns, e.g. `https://www.example.com/*`. */
  readonly matches: readonly string[];
  /** Applies the site's paywall/clutter fixes. Called once per page load. */
  run(): void | Promise<void>;
}
