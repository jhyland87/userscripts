import { describe, expect, it } from 'vitest';
import { getPath, getProp, isFunction, isObjectLike, isRecord, isString } from '../guards';

describe('guards', () => {
  it('isObjectLike', () => {
    expect(isObjectLike({})).toBe(true);
    expect(isObjectLike([])).toBe(true);
    expect(isObjectLike(() => 1)).toBe(true);
    expect(isObjectLike(null)).toBe(false);
    expect(isObjectLike('x')).toBe(false);
  });

  it('isRecord excludes arrays and null', () => {
    expect(isRecord({ a: 1 })).toBe(true);
    expect(isRecord([])).toBe(false);
    expect(isRecord(null)).toBe(false);
  });

  it('isFunction / isString', () => {
    expect(isFunction(() => 1)).toBe(true);
    expect(isFunction({})).toBe(false);
    expect(isString('')).toBe(true);
    expect(isString(1)).toBe(false);
  });

  it('getProp reads safely', () => {
    expect(getProp({ a: 1 }, 'a')).toBe(1);
    expect(getProp(undefined, 'a')).toBeUndefined();
    expect(getProp('str', 'length')).toBeUndefined();
    expect(
      getProp(
        {
          get a() {
            throw new Error('x');
          },
        },
        'a',
      ),
    ).toBeUndefined();
  });

  it('getPath follows a chain and stops at the first gap', () => {
    expect(getPath({ a: { b: [10, 20] } }, 'a', 'b', 1)).toBe(20);
    expect(getPath({ a: null }, 'a', 'b')).toBeUndefined();
    expect(getPath(undefined, 'a')).toBeUndefined();
    expect(getPath({ a: 1 })).toEqual({ a: 1 });
  });
});
