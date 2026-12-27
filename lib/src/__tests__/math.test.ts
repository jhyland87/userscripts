import { describe, expect, it } from 'vitest';
import { clamp, formatDuration, rectsOverlap } from '../math';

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

describe('rectsOverlap', () => {
  const a = { left: 0, right: 10, top: 0, bottom: 10 };

  it.each([
    ['partial overlap', 5, 15, 5, 15, true],
    ['contained', 2, 8, 2, 8, true],
    ['containing', -5, 15, -5, 15, true],
    ['shared right edge', 10, 20, 0, 10, false],
    ['shared bottom edge', 0, 10, 10, 20, false],
    ['shared corner', 10, 20, 10, 20, false],
    ['apart horizontally', 20, 30, 0, 10, false],
    ['apart vertically', 0, 10, -20, -11, false],
  ])('%s', (_name, left, right, top, bottom, expected) => {
    const b = { left, right, top, bottom };
    expect(rectsOverlap(a, b)).toBe(expected);
    expect(rectsOverlap(b, a)).toBe(expected);
  });
});
