/** Semver bump levels `pnpm release --bump name=level` accepts. */
export type BumpLevel = 'patch' | 'minor' | 'major';

/**
 * Type guard for {@link BumpLevel}.
 * @param value - Any string.
 * @returns `true` for `patch`, `minor` or `major`.
 */
export function isBumpLevel(value: string): value is BumpLevel {
  return value === 'patch' || value === 'minor' || value === 'major';
}

/**
 * Parse `x.y.z` into numbers.
 * @param version - A plain semver version.
 * @returns `[major, minor, patch]`.
 * @throws Error on anything that isn't `x.y.z`.
 */
function parse(version: string): [number, number, number] {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) throw new Error(`Not a plain x.y.z version: ${version}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/**
 * Increment a version.
 * @param version - Current `x.y.z`.
 * @param level - Which part to bump.
 * @returns The bumped version.
 * @example
 * ```typescript
 * bump('1.2.3', 'minor'); // '1.3.0'
 * ```
 */
export function bump(version: string, level: BumpLevel): string {
  const [major, minor, patch] = parse(version);
  switch (level) {
    case 'major':
      return `${major + 1}.0.0`;
    case 'minor':
      return `${major}.${minor + 1}.0`;
    case 'patch':
      return `${major}.${minor}.${patch + 1}`;
    default:
      throw new Error(`Unknown bump level: ${String(level)}`);
  }
}

/**
 * Compare two versions.
 * @param a - First version.
 * @param b - Second version.
 * @returns Negative when `a < b`, zero when equal, positive when `a > b`.
 */
export function compare(a: string, b: string): number {
  const left = parse(a);
  const right = parse(b);
  for (let index = 0; index < 3; index += 1) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}
