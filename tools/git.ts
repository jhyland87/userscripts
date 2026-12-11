/**
 * Thin wrappers around the git CLI used by the release tooling.
 * @module
 */
import { execFileSync } from 'node:child_process';
import { ROOT } from './packages.ts';

/**
 * Run git and return trimmed stdout.
 * @param args - Arguments after `git`.
 * @returns Stdout.
 */
export function git(...args: string[]): string {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
}

/**
 * The most recent `release-*` tag reachable from HEAD (excluding HEAD's own tag when asked).
 * @param excludeHead - Skip a tag that points at HEAD (used while publishing that tag).
 * @returns The tag, or `undefined` before the first release.
 */
export function previousReleaseTag(excludeHead = false): string | undefined {
  if (!hasCommits()) return undefined;
  const tags = git('tag', '--list', 'release-*', '--sort=-creatordate', '--merged', 'HEAD')
    .split('\n')
    .filter(Boolean);
  if (!excludeHead) return tags[0];
  const headTags = new Set(git('tag', '--points-at', 'HEAD').split('\n'));
  return tags.find((tag) => !headTags.has(tag));
}

/**
 * Whether any file under `paths` differs between `ref` and the working tree.
 * @param ref - A commit or tag.
 * @param paths - Repo-relative paths.
 * @returns `true` when something changed.
 */
export function changedSince(ref: string, ...paths: string[]): boolean {
  try {
    git('diff', '--quiet', ref, '--', ...paths);
    return false;
  } catch {
    return true;
  }
}

/**
 * A file's contents at `ref`, or `undefined` when it didn't exist there.
 * @param ref - A commit or tag.
 * @param file - Repo-relative path.
 * @returns The contents.
 */
export function showFile(ref: string, file: string): string | undefined {
  try {
    return git('show', `${ref}:${file}`);
  } catch {
    return undefined;
  }
}

/**
 * Whether the repository has at least one commit (a fresh `git init` has none).
 * @returns `true` once HEAD resolves.
 */
export function hasCommits(): boolean {
  try {
    git('rev-parse', '--verify', '--quiet', 'HEAD');
    return true;
  } catch {
    return false;
  }
}
