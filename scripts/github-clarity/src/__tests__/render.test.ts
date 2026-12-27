import { describe, expect, it } from 'vitest';
import { diffSpans, errorMessage, formatCount, statTitle } from '../render';

describe('formatCount', () => {
  it.each([0, 7, 12345, 1_000_000])('formats %i for the locale', (count) => {
    expect(formatCount(count)).toBe(count.toLocaleString());
  });
});

describe('diffSpans', () => {
  it('returns the additions then the deletions', () => {
    const [added, deleted] = diffSpans({ add: 12345, del: 0 });
    expect(added?.textContent).toBe(`+${(12345).toLocaleString()}`);
    expect(deleted?.textContent).toBe('\u22120');
    expect(added?.tagName).toBe('SPAN');
    expect([...(added?.classList ?? [])]).toEqual(
      expect.arrayContaining(['color-fg-success', 'fgColor-success']),
    );
    expect([...(deleted?.classList ?? [])]).toEqual(
      expect.arrayContaining(['color-fg-danger', 'fgColor-danger']),
    );
  });
});

describe('statTitle', () => {
  it('puts code and noise on two lines', () => {
    const totals = { code: { add: 2, del: 1, files: 1 }, noise: { add: 0, del: 3, files: 2 } };
    expect(statTitle(totals)).toBe('Code: 1 files, +2 \u22121\nNoise: 2 files, +0 \u22123');
  });
});

describe('errorMessage', () => {
  it.each<[unknown, string]>([
    [new Error('HTTP 404'), 'HTTP 404'],
    [new TypeError('bad'), 'bad'],
    ['plain', 'plain'],
    [42, '42'],
    [undefined, 'undefined'],
  ])('%s → %s', (error, expected) => {
    expect(errorMessage(error)).toBe(expected);
  });
});
