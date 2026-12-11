/**
 * Shared helpers for the build/release tooling: where packages live, how
 * artifacts are named, and how a build's content hash is computed.
 * @module
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Absolute path of the monorepo root. */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Directory holding one folder per userscript. */
export const SCRIPTS_DIR = path.join(ROOT, 'scripts');

/** The committed record of each script's last released version and content hash. */
export const MANIFEST_PATH = path.join(ROOT, 'release-manifest.json');

/** Every artifact ends with this, so userscript managers offer one-click install. */
export const ARTIFACT_SUFFIX = '.user.js';

/** Minimal shape of a package.json the tooling reads. */
export interface PackageJson {
  readonly name: string;
  version: string;
  readonly description?: string;
  readonly repository?: { readonly url: string } | string;
}

/** One released script in the manifest. */
export interface ManifestEntry {
  readonly version: string;
  readonly sha256: string;
}

/** `release-manifest.json`: script name → last released version and hash. */
export interface Manifest {
  readonly scripts: Record<string, ManifestEntry>;
}

/**
 * Read and parse a JSON file.
 * @param file - Absolute path.
 * @returns The parsed value.
 */
export function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, 'utf8'));
}

/**
 * Write a value as pretty JSON with a trailing newline.
 * @param file - Absolute path.
 * @param value - Any JSON-serializable value.
 */
export function writeJson(file: string, value: unknown): void {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

/**
 * Type guard for the package.json fields the tooling relies on.
 * @param value - Parsed JSON.
 * @returns `true` when `name` and `version` are strings.
 */
function isPackageJson(value: unknown): value is PackageJson {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof Reflect.get(value, 'name') === 'string' &&
    typeof Reflect.get(value, 'version') === 'string'
  );
}

/**
 * Read a package.json.
 * @param dir - The package directory.
 * @returns The parsed package.json.
 * @throws Error when it lacks a name or version.
 */
export function readPackage(dir: string): PackageJson {
  const value = readJson(path.join(dir, 'package.json'));
  if (!isPackageJson(value)) throw new Error(`${dir}/package.json needs a name and version`);
  return value;
}

/**
 * Names of every userscript package (the folder names under `scripts/`).
 * @returns Sorted script names.
 */
export function listScripts(): string[] {
  if (!existsSync(SCRIPTS_DIR)) return [];
  return readdirSync(SCRIPTS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => existsSync(path.join(SCRIPTS_DIR, name, 'package.json')))
    .sort();
}

/**
 * Absolute path of a script's built artifact.
 * @param name - Script folder name.
 * @returns `scripts/<name>/dist/<name>.user.js`.
 */
export function artifactPath(name: string): string {
  return path.join(SCRIPTS_DIR, name, 'dist', `${name}${ARTIFACT_SUFFIX}`);
}

/**
 * SHA-256 of a built userscript with its `@version` line removed, so a version
 * bump alone never counts as a change.
 * @param source - The built userscript text.
 * @returns Hex digest.
 */
export function contentHash(source: string): string {
  const normalized = source.replace(/^\/\/\s*@version\s+.*$/m, '// @version');
  return createHash('sha256').update(normalized).digest('hex');
}

/**
 * SHA-256 of a file exactly as published.
 * @param source - File contents.
 * @returns Hex digest.
 */
export function fileHash(source: string): string {
  return createHash('sha256').update(source).digest('hex');
}

/**
 * Type guard for a manifest file.
 * @param value - Parsed JSON.
 * @returns `true` when it has a `scripts` object.
 */
function isManifest(value: unknown): value is Manifest {
  return (
    typeof value === 'object' && value !== null && typeof Reflect.get(value, 'scripts') === 'object'
  );
}

/**
 * Parse manifest JSON text.
 * @param text - The manifest file contents.
 * @returns The manifest.
 * @throws Error when the text is not a manifest.
 */
export function parseManifest(text: string): Manifest {
  const value: unknown = JSON.parse(text);
  if (!isManifest(value)) throw new Error('release-manifest.json is malformed');
  return value;
}

/**
 * Read the committed manifest, or an empty one if none exists yet.
 * @returns The manifest.
 */
export function readManifest(): Manifest {
  if (!existsSync(MANIFEST_PATH)) return { scripts: {} };
  return parseManifest(readFileSync(MANIFEST_PATH, 'utf8'));
}

/**
 * `owner/repo` parsed from the root package.json `repository` field.
 * @returns For example `jhyland87/userscripts`.
 * @throws Error when the field is missing or not a GitHub URL.
 */
export function githubRepo(): string {
  const { repository } = readPackage(ROOT);
  const url = typeof repository === 'string' ? repository : repository?.url;
  const match = url ? /github\.com[/:]([^/]+\/[^/.]+)/.exec(url) : null;
  if (!match?.[1]) throw new Error('Root package.json needs a GitHub "repository" URL');
  return match[1];
}

/**
 * The stable install / auto-update URL of a script: its asset on the latest release.
 * @param name - Script folder name.
 * @returns The download URL.
 */
export function latestDownloadUrl(name: string): string {
  return `https://github.com/${githubRepo()}/releases/latest/download/${name}${ARTIFACT_SUFFIX}`;
}
