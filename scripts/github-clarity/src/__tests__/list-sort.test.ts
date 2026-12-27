// @vitest-environment node
// p-queue (imported via pr-list) cannot be constructed under happy-dom; this suite is DOM-free.
import { describe, expect, it } from 'vitest';
import { listSortKey } from '../list-sort';

describe('listSortKey', () => {
  it.each([
    ['#noise-sort=code-desc', 'code-desc'],
    ['#noise-sort=code-asc', 'code-asc'],
    ['#noise-sort=all-desc', 'all-desc'],
    ['#noise-sort=all-asc', 'all-asc'],
    ['#noise-sort=other', undefined],
    ['#noise-sort=', undefined],
    ['#noise-sort=code-desc&x=1', undefined],
    ['#code-desc', undefined],
    ['#readme', undefined],
    ['', undefined],
  ])('%j → %s', (hash, expected) => {
    expect(listSortKey(hash)).toBe(expected);
  });
});
