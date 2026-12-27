import { sameList } from '@userscripts/lib/list';
import { readStored, writeStored } from '@userscripts/lib/storage';
import picomatch from 'picomatch';

/** GM storage key holding the user's editable glob list. */
export const NOISE_GLOBS_KEY = 'noiseGlobs';
/** GM storage key holding the defaults that were last merged into the list. */
export const NOISE_GLOBS_DEFAULTS_KEY = 'noiseGlobsDefaults';

/** Files that are collapsed and left out of the "code" diffstat by default. */
export const DEFAULT_NOISE_GLOBS: readonly string[] = [
  '**/{jest,vitest}.config.{js,ts}',
  '**/sonar-project.properties',
  '**/{__tests__,test,unit,tests,__mocks__,__fixtures__,fixtures,mocks}/**',
  '*.{spec,test,e2e-spec}.{js,jsx,ts,tsx,mjs,cjs,mts,cts}',
  '*.snap',
  '**/*{swagger,openapi}*',
  '**/*{swagger,openapi}*/**',
  'readme*',
  '*.{md,mdc}',
  '{package-lock.json,yarn.lock,pnpm-lock.yaml}',
  'biome.{json,jsonc}',
  'tsconfig{,.*}.json',
  'LICENSE',
  'tsdoc.json',
  'tsconfig.{,base.}json',
];

/** Tests one repo-relative path against the active globs. */
type PathMatcher = (path: string) => boolean;

let activeGlobs: readonly string[] = DEFAULT_NOISE_GLOBS;
let matches = compileGlobs(DEFAULT_NOISE_GLOBS);

/**
 * Compile globs into one case-insensitive picomatch matcher. Like `.gitignore`,
 * a glob without a `/` matches the file name in any directory.
 * @param globs - The noise globs.
 * @returns The matcher.
 */
function compileGlobs(globs: readonly string[]): PathMatcher {
  const anchored = globs.map((glob) => (glob.includes('/') ? glob : `**/${glob}`));
  return picomatch(anchored, { nocase: true, dot: true });
}

/**
 * Type guard for a stored list.
 * @param value - Any stored value.
 * @returns `true` when `value` is an array.
 */
function isList(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

/**
 * Merge a change in the built-in defaults into the user's stored globs: globs
 * added to the defaults are appended and globs dropped from them are removed,
 * while user-added globs and user-removed defaults are left alone.
 * @param stored - The user's stored list, if any.
 * @param seeded - The defaults that were last merged in, if recorded.
 * @param defaults - The current built-in defaults.
 * @returns The globs to use.
 * @example
 * ```typescript
 * mergeNoiseGlobs(['*.md', 'mine/**'], ['*.md', '*.old'], ['*.md', '*.new']);
 * // ['*.md', 'mine/**', '*.new']
 * mergeNoiseGlobs(undefined, undefined, ['*.md']); // ['*.md']
 * ```
 */
export function mergeNoiseGlobs(
  stored: readonly unknown[] | undefined,
  seeded: readonly unknown[] | undefined,
  defaults: readonly string[],
): string[] {
  if (!stored) return [...defaults];
  const current = stored.map(String);
  const previous = new Set<unknown>(seeded ?? defaults);
  const next = new Set(defaults);
  return [
    ...current.filter((glob) => next.has(glob) || !previous.has(glob)),
    ...defaults.filter((glob) => !previous.has(glob) && !current.includes(glob)),
  ];
}

/**
 * Load the noise globs from GM storage (editable in the manager's Storage tab),
 * seeding or updating the stored list when the built-in defaults changed, and
 * compile them for {@link isNoise}.
 * @returns Resolves once the patterns are ready.
 */
export async function loadNoiseGlobs(): Promise<void> {
  const stored = await readStored(NOISE_GLOBS_KEY, isList);
  const seeded = await readStored(NOISE_GLOBS_DEFAULTS_KEY, isList);
  const globs = mergeNoiseGlobs(stored, seeded, DEFAULT_NOISE_GLOBS);
  if (!sameList(globs, stored)) await writeStored(NOISE_GLOBS_KEY, globs);
  if (!sameList(DEFAULT_NOISE_GLOBS, seeded)) {
    await writeStored(NOISE_GLOBS_DEFAULTS_KEY, DEFAULT_NOISE_GLOBS);
  }
  activeGlobs = globs;
  matches = compileGlobs(globs);
}

/**
 * Whether a changed file counts as noise (tests, lockfiles, docs, …).
 * @param path - Repo-relative file path.
 * @returns `true` when any noise glob matches.
 * @example
 * ```typescript
 * isNoise('src/__tests__/a.test.ts'); // true
 * isNoise('src/main.ts'); // false
 * ```
 */
export function isNoise(path: string): boolean {
  return matches(path);
}

/**
 * A string identifying the active globs, stored with cached stats so that
 * editing the globs invalidates them.
 * @returns The signature.
 */
export function patternsSignature(): string {
  return activeGlobs.join('\n');
}
