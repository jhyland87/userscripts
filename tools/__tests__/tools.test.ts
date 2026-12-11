import { describe, expect, it } from 'vitest';
import { extractSection, normalizeVersion, promoteUnreleased } from '../changelog.ts';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { contentHash, listScripts, readManifest, ROOT } from '../packages.ts';
import { readmeVersion, setReadmeVersions } from '../readme-versions.ts';
import { bump, compare } from '../semver.ts';
import { parseMetadata } from '../userscript-meta.ts';

const CHANGELOG = `# Changelog

## [Unreleased]

### Fixed

- A bug

## [1.0.0] - 2026-10-01

### Added

- First release
`;

describe('changelog', () => {
  it.each([
    ['v1.0.0', '1.0.0'],
    [' 2.3.4 ', '2.3.4'],
  ])('normalizeVersion(%j) → %s', (input, expected) => {
    expect(normalizeVersion(input)).toBe(expected);
  });

  it('extracts a released section and the Unreleased section', () => {
    expect(extractSection(CHANGELOG, 'v1.0.0')).toBe('### Added\n\n- First release');
    expect(extractSection(CHANGELOG, 'Unreleased')).toBe('### Fixed\n\n- A bug');
    expect(extractSection(CHANGELOG, '9.9.9')).toBeUndefined();
  });

  it('promotes Unreleased entries under the new version and leaves Unreleased empty', () => {
    const out = promoteUnreleased(CHANGELOG, '1.0.1', '2026-11-22', 'fallback');
    expect(extractSection(out, 'Unreleased')).toBeUndefined();
    expect(extractSection(out, '1.0.1')).toBe('### Fixed\n\n- A bug');
    expect(out).toContain('## [1.0.1] - 2026-11-22');
    expect(extractSection(out, '1.0.0')).toBe('### Added\n\n- First release');
  });

  it('uses the fallback body when Unreleased is empty', () => {
    const empty = '## [Unreleased]\n\n## [1.0.0] - 2026-10-01\n\n- x\n';
    expect(
      extractSection(promoteUnreleased(empty, '1.0.1', '2026-11-22', '- Rebuilt'), '1.0.1'),
    ).toBe('- Rebuilt');
  });

  it('throws without an Unreleased heading', () => {
    expect(() => promoteUnreleased('## [1.0.0]\n', '1.0.1', 'd', 'f')).toThrow(/Unreleased/);
  });
});

describe('contentHash', () => {
  const build = (version: string, body = 'code();'): string =>
    `// ==UserScript==\n// @name X\n// @version      ${version}\n// ==/UserScript==\n${body}\n`;

  it('ignores the @version line', () => {
    expect(contentHash(build('1.0.0'))).toBe(contentHash(build('1.0.1')));
  });

  it('changes when the code changes', () => {
    expect(contentHash(build('1.0.0'))).not.toBe(contentHash(build('1.0.0', 'other();')));
  });
});

describe('semver', () => {
  it.each([
    ['1.2.3', 'patch', '1.2.4'],
    ['1.2.3', 'minor', '1.3.0'],
    ['1.2.3', 'major', '2.0.0'],
  ] as const)('bump(%s, %s) → %s', (version, level, expected) => {
    expect(bump(version, level)).toBe(expected);
  });

  it('compares numerically, not lexically', () => {
    expect(compare('1.10.0', '1.9.0')).toBeGreaterThan(0);
    expect(compare('1.0.0', '1.0.0')).toBe(0);
    expect(compare('0.9.9', '1.0.0')).toBeLessThan(0);
  });

  it('rejects non x.y.z versions', () => {
    expect(() => bump('1.2', 'patch')).toThrow();
  });
});

describe('parseMetadata', () => {
  it('collects repeated keys and valueless keys', () => {
    const meta = parseMetadata(
      '// ==UserScript==\n// @match a\n// @match b\n// @noframes\n// ==/UserScript==\n',
    );
    expect(meta.get('match')).toEqual(['a', 'b']);
    expect(meta.get('noframes')).toEqual(['']);
  });
});

describe('root README script table', () => {
  const TABLE = [
    '| Script | Version | What it does |',
    '| --- | --- | --- |',
    '| [A](https://example.com/releases/latest/download/alpha.user.js) | 1.0.0 | Does A. |',
    '| [B](https://example.com/releases/latest/download/alpha-beta.user.js) | 0.2.9 | Does B. |',
  ].join('\n');

  it('reads and rewrites only the matching row', () => {
    const out = setReadmeVersions(TABLE, { alpha: '1.0.1', missing: '9.9.9' });
    expect(readmeVersion(out, 'alpha')).toBe('1.0.1');
    expect(readmeVersion(out, 'alpha-beta')).toBe('0.2.9');
    expect(readmeVersion(out, 'missing')).toBeUndefined();
    expect(out).toContain('| 1.0.1 | Does A. |');
  });

  const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const released = readManifest().scripts;

  it.each(listScripts())('lists %s with its released version', (name) => {
    const shown = readmeVersion(readme, name);
    expect(shown, `${name} has no row in the root README`).toBeDefined();
    // A script that has never been released shows the version it will ship at.
    if (released[name]) expect(shown).toBe(released[name].version);
  });
});
