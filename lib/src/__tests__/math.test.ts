import { describe, expect, it } from 'vitest';
import { clamp, formatDuration } from '../math';

describe('clamp', () => {
  it.each([
    [5, 0, 10, 5],
    [-1, 0, 10, 0],
    [12, 0, 10, 10],
    [0.5, 1, 6, 1],
  ])('clamp(%d, %d, %d) → %d', (value, min, max, expected) => {
    expect(clamp(value, min, max)).toBe(expected);
  });
});

describe('formatDuration', () => {
  it.each([
    [0, '0:00'],
    [9.4, '0:09'],
    [9.6, '0:10'],
    [83, '1:23'],
    [600, '10:00'],
    [3600, '1:00:00'],
    [3723, '1:02:03'],
    [-5, '0:00'],
    [Number.NaN, '0:00'],
    [Number.POSITIVE_INFINITY, '0:00'],
  ])('formatDuration(%d) → %s', (seconds, expected) => {
    expect(formatDuration(seconds)).toBe(expected);
  });
});
