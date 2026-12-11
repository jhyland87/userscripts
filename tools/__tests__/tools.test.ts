import { describe, expect, it } from 'vitest';
import { extractSection, normalizeVersion, promoteUnreleased } from '../changelog.ts';
import { contentHash } from '../packages.ts';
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
