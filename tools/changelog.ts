/**
 * Keep a Changelog helpers: read one version's section, check `[Unreleased]`,
 * and promote `[Unreleased]` to a released version.
 * @module
 */

/** Heading regex for `## [x.y.z]` / `## x.y.z` / `## [Unreleased]`. */
const HEADING = /^##\s+\[?([^\]\s]+)\]?/;

/**
 * Strip a leading `v` and whitespace so `v0.3.0` and `0.3.0` match.
 * @param version - A version or tag.
 * @returns The bare version.
 * @example
 * ```typescript
 * normalizeVersion('v0.3.0'); // '0.3.0'
 * ```
 */
export function normalizeVersion(version: string): string {
  return version.trim().replace(/^[vV]/, '');
}

/**
 * Line range of a section body: from after its heading to before the next `## `.
 * @param lines - Changelog lines.
 * @param version - Section name (a version, or `Unreleased`).
 * @returns `[start, end)` indices, or `undefined` when the section is missing.
 */
function sectionRange(lines: readonly string[], version: string): [number, number] | undefined {
  const target = normalizeVersion(version).toLowerCase();
  const start = lines.findIndex((line) => {
    const match = HEADING.exec(line);
    return match?.[1] !== undefined && normalizeVersion(match[1]).toLowerCase() === target;
  });
  if (start === -1) return undefined;
  const next = lines.findIndex((line, index) => index > start && /^##\s/.test(line));
  return [start + 1, next === -1 ? lines.length : next];
}

/**
 * The body of one section, trimmed.
 * @param changelog - Full changelog text.
 * @param version - Section to read, with or without a leading `v`, or `Unreleased`.
 * @returns The body, or `undefined` when missing or empty.
 * @example
 * ```typescript
 * extractSection('## [0.3.0] - 2026-07-31\n\n### Added\n\n- Thing\n', 'v0.3.0');
 * // '### Added\n\n- Thing'
 * ```
 */
export function extractSection(changelog: string, version: string): string | undefined {
  const lines = changelog.split(/\r?\n/);
  const range = sectionRange(lines, version);
  if (!range) return undefined;
  const body = lines
    .slice(...range)
    .join('\n')
    .trim();
  return body.length > 0 ? body : undefined;
}

/**
 * Move the `[Unreleased]` entries under a new `## [version] - date` heading and
 * leave an empty `[Unreleased]` above it. When `[Unreleased]` is empty,
 * `fallback` becomes the new section's body.
 * @param changelog - Full changelog text.
 * @param version - The version being released.
 * @param date - Release date, `YYYY-MM-DD`.
 * @param fallback - Body to use when there are no unreleased entries.
 * @returns The updated changelog.
 * @throws Error when there is no `## [Unreleased]` heading.
 * @example
 * ```typescript
 * promoteUnreleased('## [Unreleased]\n\n- Fix\n', '1.0.1', '2026-11-22', '- Rebuilt');
 * // '## [Unreleased]\n\n## [1.0.1] - 2026-11-22\n\n- Fix\n'
 * ```
 */
export function promoteUnreleased(
  changelog: string,
  version: string,
  date: string,
  fallback: string,
): string {
  const lines = changelog.split(/\r?\n/);
  const range = sectionRange(lines, 'Unreleased');
  if (!range) throw new Error('CHANGELOG.md has no "## [Unreleased]" section');
  const [start, end] = range;
  const body = lines.slice(start, end).join('\n').trim() || fallback;
  const released = ['', `## [${normalizeVersion(version)}] - ${date}`, '', body, ''];
  return [...lines.slice(0, start), ...released, ...lines.slice(end)].join('\n');
}
