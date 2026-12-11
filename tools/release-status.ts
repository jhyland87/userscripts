/**
 * Works out, for every script, whether its build output differs from the last
 * release and whether its changelog is ready. Shared by `release.ts` and
 * `verify-release.ts` so they can't disagree.
 * @module
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { extractSection } from './changelog.ts';
import { changedSince, previousReleaseTag } from './git.ts';
import {
  SCRIPTS_DIR,
  artifactPath,
  contentHash,
  listScripts,
  readManifest,
  readPackage,
  type ManifestEntry,
} from './packages.ts';

/** Release state of one script. */
export interface ScriptStatus {
  readonly name: string;
  /** Version in its package.json. */
  readonly packageVersion: string;
  /** Last released entry, or `undefined` for a script never released. */
  readonly released?: ManifestEntry;
  /** Content hash of the current build (version line excluded). */
  readonly hash: string;
  /** Build output differs from the last release (or it was never released). */
  readonly changed: boolean;
  /** Files inside `scripts/<name>/` (excluding dist) changed since the last release tag. */
  readonly ownFilesChanged: boolean;
  /** `[Unreleased]` changelog body, if any. */
  readonly unreleasedNotes?: string;
}

/**
 * Read one script's built artifact.
 * @param name - Script folder name.
 * @returns The built text.
 * @throws Error when the script hasn't been built.
 */
export function readArtifact(name: string): string {
  const file = artifactPath(name);
  if (!existsSync(file)) throw new Error(`${name} is not built (${file}); run \`pnpm build\``);
  return readFileSync(file, 'utf8');
}

/**
 * Compute the release status of every script from its current build.
 * @returns One entry per script, sorted by name.
 */
export function collectStatus(): ScriptStatus[] {
  const manifest = readManifest();
  const tag = previousReleaseTag();
  return listScripts().map((name) => {
    const dir = path.join(SCRIPTS_DIR, name);
    const hash = contentHash(readArtifact(name));
    const released = manifest.scripts[name];
    const changelogFile = path.join(dir, 'CHANGELOG.md');
    const changelog = existsSync(changelogFile) ? readFileSync(changelogFile, 'utf8') : '';
    const unreleasedNotes = extractSection(changelog, 'Unreleased');
    return {
      name,
      packageVersion: readPackage(dir).version,
      ...(released && { released }),
      hash,
      changed: released?.sha256 !== hash,
      ownFilesChanged:
        tag === undefined || changedSince(tag, `scripts/${name}`, `:!scripts/${name}/dist`),
      ...(unreleasedNotes !== undefined && { unreleasedNotes }),
    };
  });
}

/**
 * Scripts whose own code changed but whose `[Unreleased]` changelog is empty.
 * Lib-only changes are exempt: the release writes a "shared library" entry for those.
 * @param statuses - From {@link collectStatus}.
 * @returns The offending script names.
 */
export function missingChangelogs(statuses: readonly ScriptStatus[]): string[] {
  return statuses
    .filter((s) => s.changed && s.released && s.ownFilesChanged && !s.unreleasedNotes)
    .map((s) => s.name);
}
