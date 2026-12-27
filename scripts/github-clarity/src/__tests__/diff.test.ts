import { describe, expect, it } from 'vitest';
import { changeSize, countDiff, type DiffTotals, diffSquares, isDiffTotals } from '../diff';

const DIFF = [
  'diff --git a/src/a.ts b/src/a.ts',
  'index 111..222 100644',
  '--- a/src/a.ts',
  '+++ b/src/a.ts',
  '@@ -1,2 +1,3 @@',
  ' context',
  '-old',
  '+new',
  '+added',
  '@@ -10 +11 @@',
  '-gone',
  '\\ No newline at end of file',
  'diff --git a/README.md b/README.md',
  '--- a/README.md',
  '+++ b/README.md',
  '@@ -1 +1 @@',
  '-before',
  '+after',
  'diff --git a/old.png b/new.png',
  'similarity index 100%',
  'rename from old.png',
  'rename to new.png',
  '',
].join('\n');

const isMarkdown = (path: string): boolean => path.endsWith('.md');
const zero = { add: 0, del: 0, files: 0 };

describe('countDiff', () => {
  it('splits counts into code and noise and lists the paths', () => {
    expect(countDiff(DIFF, isMarkdown)).toEqual({
      totals: { code: { add: 2, del: 2, files: 2 }, noise: { add: 1, del: 1, files: 1 } },
      paths: ['src/a.ts', 'README.md', 'new.png'],
    });
  });

  it.each(['', 'not a diff\n+x\n-y', '@@ -1 +1 @@\n+x'])('counts nothing in %j', (text) => {
    expect(countDiff(text, isMarkdown)).toEqual({
      totals: { code: zero, noise: zero },
      paths: [],
    });
  });
});

describe('isDiffTotals', () => {
  const count = { add: 1, del: 0, files: 1 };

  it('accepts valid totals', () => {
    expect(isDiffTotals({ code: count, noise: count })).toBe(true);
  });

  it.each<[string, unknown]>([
    ['undefined', undefined],
    ['null', null],
    ['an array', []],
    ['no noise', { code: count }],
    ['empty counts', { code: {}, noise: {} }],
    ['a string add', { code: { ...count, add: '1' }, noise: count }],
    ['a missing files', { code: count, noise: { add: 1, del: 1 } }],
  ])('rejects %s', (_name, value) => {
    expect(isDiffTotals(value)).toBe(false);
  });
});

describe('changeSize', () => {
  const totals: DiffTotals = {
    code: { add: 2, del: 1, files: 1 },
    noise: { add: 5, del: 4, files: 1 },
  };

  it.each([
    ['code', 3],
    ['all', 12],
    ['other', 3],
  ])('%s → %d', (field, expected) => {
    expect(changeSize(totals, field)).toBe(expected);
  });
});

describe('diffSquares', () => {
  it.each([
    [0, 0, 0, 0],
    [2, 1, 2, 1],
    [90, 10, 4, 0],
    [5, 0, 5, 0],
    [0, 100, 0, 5],
    [50, 50, 2, 2],
  ])('+%d -%d → %d green, %d red', (add, del, green, red) => {
    expect(diffSquares({ add, del })).toEqual([
      ...Array<string>(green).fill('add'),
      ...Array<string>(red).fill('del'),
      ...Array<string>(5 - green - red).fill('neutral'),
    ]);
  });
});
