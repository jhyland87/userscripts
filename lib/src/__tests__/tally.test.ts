import { describe, expect, it } from 'vitest';
import { mostCommon } from '../tally';

describe('mostCommon', () => {
  it('returns the most frequent value', () => {
    expect(mostCommon(['a', 'b', 'b', 'c'])).toBe('b');
  });

  it('breaks ties in favour of the first seen', () => {
    expect(mostCommon(['x', 'y', 'y', 'x'])).toBe('x');
  });

  it('returns undefined for empty input', () => {
    expect(mostCommon([])).toBeUndefined();
  });

  it('accepts any iterable', () => {
    expect(mostCommon(new Set(['only']))).toBe('only');
  });
});
