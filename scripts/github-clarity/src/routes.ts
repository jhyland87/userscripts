/** Hex commit id, abbreviated or full. */
const SHA = '[0-9a-f]{7,40}';
const PR_BASE = /^\/[^/]+\/[^/]+\/pull\/\d+/;
// "files" is the classic tab, "changes" the newer one; neither with a commit suffix.
const FILES_TAB = /^\/[^/]+\/[^/]+\/pull\/\d+\/(?:files|changes)\/?$/;
const COMMIT = new RegExp(`^/[^/]+/[^/]+/commit/${SHA}$`);
const COMPARE = /^\/[^/]+\/[^/]+\/compare\/.+/;
const PR_COMMIT = new RegExp(`^(/[^/]+/[^/]+)/pull/\\d+/(?:commits|changes)/(${SHA})$`);
const SHA_RANGE = /\/compare\/[0-9a-f]{40}\.{2,3}[0-9a-f]{40}$/;

/**
 * The pull request a page belongs to.
 * @param pathname - `location.pathname`.
 * @returns `/owner/repo/pull/N`, or `undefined` off pull request pages.
 * @example
 * ```typescript
 * prBase('/o/r/pull/12/commits'); // '/o/r/pull/12'
 * prBase('/o/r/issues/3'); // undefined
 * ```
 */
export function prBase(pathname: string): string | undefined {
  return PR_BASE.exec(pathname)?.[0];
}

/**
 * Whether the page is a pull request's full file diff.
 * @param pathname - `location.pathname`.
 * @returns `true` on `/pull/N/files` and `/pull/N/changes`.
 * @example
 * ```typescript
 * isFilesTab('/o/r/pull/12/changes'); // true
 * isFilesTab('/o/r/pull/12'); // false
 * ```
 */
export function isFilesTab(pathname: string): boolean {
  return FILES_TAB.test(pathname);
}

/**
 * The path whose `.diff` describes a commit, PR-commit or compare page.
 * A commit opened from a pull request is diffed as the standalone commit.
 * @param pathname - `location.pathname`.
 * @returns The diff path, or `undefined` on any other page.
 * @example
 * ```typescript
 * diffPagePath('/o/r/commit/abc1234'); // '/o/r/commit/abc1234'
 * diffPagePath('/o/r/pull/12/commits/abc1234'); // '/o/r/commit/abc1234'
 * diffPagePath('/o/r/compare/main...dev'); // '/o/r/compare/main...dev'
 * diffPagePath('/o/r/pull/12/files'); // undefined
 * ```
 */
export function diffPagePath(pathname: string): string | undefined {
  if (COMMIT.test(pathname) || COMPARE.test(pathname)) return pathname;
  const prCommit = PR_COMMIT.exec(pathname);
  return prCommit ? `${prCommit[1]}/commit/${prCommit[2]}` : undefined;
}

/**
 * Whether file diffs are shown, so the collapse modes and hotkeys apply.
 * @param pathname - `location.pathname`.
 * @returns `true` on the PR files tab and on commit, PR-commit and compare pages.
 * @example
 * ```typescript
 * hasFileDiffs('/o/r/pull/12/files'); // true
 * hasFileDiffs('/o/r/pulls'); // false
 * ```
 */
export function hasFileDiffs(pathname: string): boolean {
  return isFilesTab(pathname) || diffPagePath(pathname) !== undefined;
}

/**
 * Whether the page is a pull request list.
 * @param pathname - `location.pathname`.
 * @returns `true` on `/owner/repo/pulls` and the global `/pulls`.
 * @example
 * ```typescript
 * isPullList('/o/r/pulls'); // true
 * isPullList('/o/r/pull/1'); // false
 * ```
 */
export function isPullList(pathname: string): boolean {
  return /\/pulls\/?$/.test(pathname);
}

/**
 * Whether a diff path always yields the same diff, so it can be cached without
 * a freshness check. Branch names move, so a compare range only qualifies when
 * both ends are full SHAs.
 * @param diffPath - A path from {@link diffPagePath}.
 * @returns `true` for commits and SHA-to-SHA compare ranges.
 * @example
 * ```typescript
 * isImmutableDiff('/o/r/commit/abc1234'); // true
 * isImmutableDiff('/o/r/compare/main...dev'); // false
 * ```
 */
export function isImmutableDiff(diffPath: string): boolean {
  return !diffPath.includes('/compare/') || SHA_RANGE.test(diffPath);
}

/**
 * The pull request a link points at.
 * @param href - A link's `href`, relative or absolute.
 * @param origin - The page origin, to resolve relative links.
 * @returns `/owner/repo/pull/N` when the link is exactly a PR page, else `undefined`.
 * @example
 * ```typescript
 * pullLinkBase('/o/r/pull/7', 'https://github.com'); // '/o/r/pull/7'
 * pullLinkBase('/o/r/pull/7/checks', 'https://github.com'); // undefined
 * ```
 */
export function pullLinkBase(href: string, origin: string): string | undefined {
  let pathname: string;
  try {
    pathname = new URL(href, origin).pathname;
  } catch {
    return undefined;
  }
  const base = prBase(pathname);
  return base === pathname ? base : undefined;
}
