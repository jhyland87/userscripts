/**
 * The metadata checks every userscript package runs against its own build, so
 * the naming, version and update-URL rules are enforced in one place.
 * @module
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ARTIFACT_SUFFIX, latestDownloadUrl, readPackage } from './packages.ts';
import { readArtifact } from './release-status.ts';
import { metaValue, parseMetadata } from './userscript-meta.ts';

/** What a package asserts about its own metadata block. */
export interface MetadataExpectations {
  /** Exact `@name`. */
  readonly name: string;
  /** Exact, order-insensitive `@grant` list (`['none']` for no grants). */
  readonly grants: readonly string[];
  /** Exact, order-insensitive `@match` list, when the script uses `@match`. */
  readonly matches?: readonly string[];
}

/**
 * Register the standard metadata tests for one package. Call from
 * `scripts/<name>/test/metadata.test.ts`; the package must be built first.
 * @param testUrl - `import.meta.url` of the calling test file.
 * @param expected - The package's own expectations.
 */
export function describeUserscriptMetadata(testUrl: string, expected: MetadataExpectations): void {
  const dir = path.resolve(path.dirname(fileURLToPath(testUrl)), '..');
  const name = path.basename(dir);

  describe(`${name} metadata`, () => {
    const meta = parseMetadata(readArtifact(name));

    it(`is built as ${name}${ARTIFACT_SUFFIX} with @name ${expected.name}`, () => {
      expect(metaValue(meta, 'name')).toBe(expected.name);
    });

    it('@version matches package.json', () => {
      expect(metaValue(meta, 'version')).toBe(readPackage(dir).version);
    });

    it('updates from the latest-release asset, never from a branch', () => {
      expect(metaValue(meta, 'updateURL')).toBe(latestDownloadUrl(name));
      expect(metaValue(meta, 'downloadURL')).toBe(latestDownloadUrl(name));
      expect(latestDownloadUrl(name).endsWith(ARTIFACT_SUFFIX)).toBe(true);
    });

    it('declares exactly the expected grants', () => {
      expect([...(meta.get('grant') ?? [])].sort()).toEqual([...expected.grants].sort());
    });

    it.runIf(expected.matches !== undefined)('declares exactly the expected matches', () => {
      expect([...(meta.get('match') ?? [])].sort()).toEqual([...(expected.matches ?? [])].sort());
    });
  });
}
