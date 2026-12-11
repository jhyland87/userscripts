/**
 * Keeps the Version column of the root README's script table in step with releases.
 * @module
 */
import { ARTIFACT_SUFFIX } from './packages.ts';

/**
 * The table row for one script: the row whose install link ends in `<name>.user.js`.
 * Captures everything up to the version cell, the version, and the rest of the row.
 * @param name - Script folder name.
 * @returns A multiline pattern with three groups.
 */
function rowPattern(name: string): RegExp {
  const artifact = `${name}${ARTIFACT_SUFFIX}`.replaceAll('.', '\\.');
  return new RegExp(`^(\\|[^|\\n]*/${artifact}\\)[^|\\n]*\\|\\s*)([^|\\s]*)(\\s*\\|.*)$`, 'm');
}

/**
 * The version the README's script table shows for a script.
 * @param readme - README text.
 * @param name - Script folder name.
 * @returns The version cell's text, or `undefined` when the script has no row.
 * @example
 * ```typescript
 * readmeVersion(readme, 'news-liberator'); // '1.0.0'
 * ```
 */
export function readmeVersion(readme: string, name: string): string | undefined {
  return rowPattern(name).exec(readme)?.[2];
}

/**
 * Set the version shown for each script in the README's script table.
 * @param readme - README text.
 * @param versions - Script folder name → version.
 * @returns The updated text. Scripts without a row are left out.
 * @example
 * ```typescript
 * setReadmeVersions(readme, { 'news-liberator': '1.0.1' });
 * ```
 */
export function setReadmeVersions(
  readme: string,
  versions: Readonly<Record<string, string>>,
): string {
  let out = readme;
  for (const [name, version] of Object.entries(versions)) {
    out = out.replace(rowPattern(name), `$1${version}$3`);
  }
  return out;
}
