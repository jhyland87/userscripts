import { describe, expect, it } from 'vitest';
import { sameList } from '../list';

describe('sameList', () => {
  it.each<[string, unknown, unknown, boolean]>([
    ['same order', ['a', 'b'], ['a', 'b'], true],
    ['different order', ['a', 'b', 'c'], ['c', 'a', 'b'], true],
    ['both empty', [], [], true],
    ['different lengths', ['a'], ['a', 'b'], false],
    ['different items', ['a', 'b'], ['a', 'c'], false],
    ['duplicates count', ['a', 'a', 'b'], ['a', 'b', 'b'], false],
    ['matching duplicates', [1, 2, 1], [1, 1, 2], true],
    ['types differ', [1], ['1'], false],
    ['equal objects', [{ a: 1 }, { b: 2 }], [{ b: 2 }, { a: 1 }], true],
    ['different objects', [{ a: 1 }], [{ a: 2 }], false],
    ['undefined items', [undefined], [undefined], true],
    ['undefined vs string', [undefined], ['undefined'], false],
    ['second undefined', ['a'], undefined, false],
    ['first undefined', undefined, ['a'], false],
    ['both undefined', undefined, undefined, false],
    ['strings', 'ab', 'ab', false],
  ])('%s', (_name, a, b, expected) => {
    expect(sameList(a, b)).toBe(expected);
  });

  it('does not reorder its inputs', () => {
    const a = ['b', 'a'];
    const b = ['a', 'b'];
    sameList(a, b);
    expect(a).toEqual(['b', 'a']);
    expect(b).toEqual(['a', 'b']);
  });
});
