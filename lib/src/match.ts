import { escapeRegExp } from './regex';

/** `<scheme>://<host><path>`, per the userscript `@match` grammar. */
const MATCH_PATTERN = /^(\*|https?|file|ftp):\/\/([^/]*)(\/.*)$/;

/**
 * Convert a userscript `@match` pattern into an anchored `RegExp`.
 *
 * Supports a `*` scheme (http or https), `*` / `*.domain` hosts (the latter
 * also matches the bare domain, like the userscript managers do), and `*`
 * wildcards in the path.
 *
 * @param pattern - A `@match` pattern such as `https://*.example.com/*`.
 * @returns A `RegExp` to test against `origin + pathname + search`.
 * @throws Error when the pattern is not a valid match pattern.
 * @example
 * ```typescript
 * matchPatternToRegExp('https://*.nikkei.com/*').test('https://asia.nikkei.com/a'); // true
 * matchPatternToRegExp('https://wwd.com/*').test('https://evil.com/wwd.com/'); // false
 * ```
 * @category Utilities
 * @group Routing
 * @source
 */
export function matchPatternToRegExp(pattern: string): RegExp {
  const parts = MATCH_PATTERN.exec(pattern);
  const scheme = parts?.[1];
  const host = parts?.[2];
  const path = parts?.[3];
  if (scheme === undefined || host === undefined || path === undefined || host === '') {
    throw new Error(`Invalid @match pattern: ${pattern}`);
  }

  let hostSource: string;
  if (host === '*') {
    hostSource = '[^/]+';
  } else if (host.startsWith('*.')) {
    hostSource = `(?:[^/]+\\.)?${escapeRegExp(host.slice(2))}`;
  } else {
    hostSource = escapeRegExp(host);
  }

  const schemeSource = scheme === '*' ? 'https?' : scheme;
  const pathSource = path.split('*').map(escapeRegExp).join('.*');
  return new RegExp(`^${schemeSource}://${hostSource}${pathSource}$`);
}

/**
 * Whether `url` is matched by any of the `@match` `patterns`.
 *
 * @param patterns - `@match` patterns to try.
 * @param url - A full URL; the fragment is ignored.
 * @returns `true` when at least one pattern matches.
 * @example
 * ```typescript
 * urlMatches(['https://wwd.com/*'], 'https://wwd.com/fashion/?a=1#top'); // true
 * urlMatches(['https://wwd.com/*'], 'http://wwd.com/'); // false
 * ```
 * @category Utilities
 * @group Routing
 * @source
 */
export function urlMatches(patterns: readonly string[], url: string): boolean {
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return false;
  }
  const subject = `${target.protocol}//${target.hostname}${target.pathname}${target.search}`;
  return patterns.some((pattern) => matchPatternToRegExp(pattern).test(subject));
}
