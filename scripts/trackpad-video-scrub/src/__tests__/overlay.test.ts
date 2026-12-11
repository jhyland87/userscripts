import { describe, expect, it } from 'vitest';
import { overlayText } from '../overlay';

describe('overlayText', () => {
  it.each([
    [83, 2700, 73, '⏩ 1:23 / 45:00  (+0:10)'],
    [60, 2700, 90, '⏪ 1:00 / 45:00  (−0:30)'],
    [3723, 7200, 3600, '⏩ 1:02:03 / 2:00:00  (+2:03)'],
  ])('overlayText(%d, %d, %d) → %s', (target, end, start, expected) => {
    expect(overlayText(target, end, start)).toBe(expected);
  });
});
