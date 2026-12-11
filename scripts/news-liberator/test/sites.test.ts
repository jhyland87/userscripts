import { describe, expect, it } from 'vitest';
import { matchPatternToRegExp } from '@userscripts/lib/match';
import { matchPatterns, sites } from '../src/sites';

// Same glob the registry uses, to get the file names (the registry drops them).
const files = Object.keys(import.meta.glob(['../src/sites/*.ts', '!../src/sites/index.ts']));

describe('site registry', () => {
  it('finds every site module', () => {
    expect(sites).toHaveLength(files.length);
    expect(sites.length).toBeGreaterThan(0);
  });

  it('gives each site a unique name equal to its file name', () => {
    const fileNames = files.map((f) => f.replace(/^.*\//, '').replace(/\.ts$/, '')).sort();
    expect(sites.map((s) => s.name).sort()).toEqual(fileNames);
  });

  it.each(sites.map((site) => [site.name, site] as const))(
    '%s has valid @match patterns and a run function',
    (_name, site) => {
      expect(site.matches.length).toBeGreaterThan(0);
      for (const pattern of site.matches) {
        expect(() => matchPatternToRegExp(pattern)).not.toThrow();
        expect(pattern).toMatch(/^https:\/\//);
      }
      expect(typeof site.run).toBe('function');
    },
  );

  it('does not register the same @match pattern twice', () => {
    const all = sites.flatMap((s) => s.matches);
    expect(new Set(all).size).toBe(all.length);
    expect(matchPatterns).toEqual(all);
  });
});
