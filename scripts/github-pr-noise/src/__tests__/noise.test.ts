import { gmStore, resetGm } from '@userscripts/lib/testing/gm-stub';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const load = () => import('../noise');

beforeEach(() => {
  resetGm();
  vi.resetModules();
});

describe('mergeNoiseGlobs', () => {
  it.each<[string, string[] | undefined, string[] | undefined, string[], string[]]>([
    ['uses the defaults with no stored list', undefined, undefined, ['a', 'b'], ['a', 'b']],
    ['ignores seeded with no stored list', undefined, ['z'], ['a'], ['a']],
    ['appends a new default', ['a'], ['a'], ['a', 'b'], ['a', 'b']],
    ['removes a dropped default', ['a', 'old'], ['a', 'old'], ['a'], ['a']],
    ['keeps a user-added glob', ['a', 'mine'], ['a'], ['a', 'b'], ['a', 'mine', 'b']],
    ['keeps a user-removed default removed', ['b'], ['a', 'b'], ['a', 'b'], ['b']],
    ['does not duplicate a user glob now default', ['a', 'b'], ['a'], ['a', 'b'], ['a', 'b']],
    ['treats missing seeded as the defaults', ['mine'], undefined, ['a'], ['mine']],
    ['keeps an emptied list empty', [], ['a'], ['a'], []],
  ])('%s', async (_name, stored, seeded, defaults, expected) => {
    const { mergeNoiseGlobs } = await load();
    expect(mergeNoiseGlobs(stored, seeded, defaults)).toEqual(expected);
  });

  it('stringifies stored values of the wrong type', async () => {
    const { mergeNoiseGlobs } = await load();
    expect(mergeNoiseGlobs([1, null], [], [])).toEqual(['1', 'null']);
  });
});

describe('isNoise with the default globs', () => {
  it.each([
    'jest.config.js',
    'packages/a/vitest.config.ts',
    'sonar-project.properties',
    'src/__tests__/a.ts',
    'test/a.ts',
    'a/unit/b.ts',
    'tests/x.py',
    'src/__mocks__/fs.ts',
    'src/__fixtures__/a.json',
    'fixtures/a.html',
    'mocks/a.ts',
    'src/a.test.ts',
    'src/a.spec.jsx',
    'app.e2e-spec.ts',
    'src/__snapshots__/a.snap',
    'docs/openapi.yaml',
    'api/swagger/v1.json',
    'README.md',
    'readme.txt',
    '.cursor/rules/a.mdc',
    'package-lock.json',
    'yarn.lock',
    'web/pnpm-lock.yaml',
    'biome.jsonc',
    'tsconfig.json',
    'tsconfig.build.json',
    'tsconfig.base.json',
    'LICENSE',
    'tsdoc.json',
  ])('noise: %s', async (path) => {
    const { isNoise } = await load();
    expect(isNoise(path)).toBe(true);
  });

  it.each([
    'src/main.ts',
    'src/test.ts',
    'src/testing/a.ts',
    'src/latest/a.ts',
    'src/contest.ts',
    'package.json',
    'vite.config.ts',
    'src/license.ts',
    'src/md.ts',
  ])('code: %s', async (path) => {
    const { isNoise } = await load();
    expect(isNoise(path)).toBe(false);
  });
});

describe('loadNoiseGlobs', () => {
  it('seeds both storage keys on first run', async () => {
    const { loadNoiseGlobs, DEFAULT_NOISE_GLOBS, NOISE_GLOBS_KEY, NOISE_GLOBS_DEFAULTS_KEY } =
      await load();
    await loadNoiseGlobs();
    expect(gmStore.get(NOISE_GLOBS_KEY)).toEqual(DEFAULT_NOISE_GLOBS);
    expect(gmStore.get(NOISE_GLOBS_DEFAULTS_KEY)).toEqual(DEFAULT_NOISE_GLOBS);
  });

  it('honours a user-added glob and changes the signature', async () => {
    const noise = await load();
    const stored = [...noise.DEFAULT_NOISE_GLOBS, 'generated/**'];
    gmStore.set(noise.NOISE_GLOBS_KEY, stored);
    gmStore.set(noise.NOISE_GLOBS_DEFAULTS_KEY, [...noise.DEFAULT_NOISE_GLOBS]);
    const before = noise.patternsSignature();
    expect(noise.isNoise('generated/api.ts')).toBe(false);

    await noise.loadNoiseGlobs();

    expect(noise.isNoise('generated/api.ts')).toBe(true);
    expect(gmStore.get(noise.NOISE_GLOBS_KEY)).toEqual(stored);
    expect(noise.patternsSignature()).not.toBe(before);
  });

  it('does not rewrite a list that is only reordered', async () => {
    const noise = await load();
    const reordered = [...noise.DEFAULT_NOISE_GLOBS].reverse();
    gmStore.set(noise.NOISE_GLOBS_KEY, reordered);
    gmStore.set(noise.NOISE_GLOBS_DEFAULTS_KEY, reordered);
    await noise.loadNoiseGlobs();
    expect(gmStore.get(noise.NOISE_GLOBS_KEY)).toBe(reordered);
    expect(gmStore.get(noise.NOISE_GLOBS_DEFAULTS_KEY)).toBe(reordered);
  });

  it('replaces stored values of the wrong type with the defaults', async () => {
    const noise = await load();
    gmStore.set(noise.NOISE_GLOBS_KEY, 'generated/**');
    gmStore.set(noise.NOISE_GLOBS_DEFAULTS_KEY, 42);
    await noise.loadNoiseGlobs();
    expect(gmStore.get(noise.NOISE_GLOBS_KEY)).toEqual(noise.DEFAULT_NOISE_GLOBS);
    expect(gmStore.get(noise.NOISE_GLOBS_DEFAULTS_KEY)).toEqual(noise.DEFAULT_NOISE_GLOBS);
  });
});
