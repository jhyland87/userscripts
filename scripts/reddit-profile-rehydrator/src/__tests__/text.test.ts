import { describe, expect, it } from 'vitest';
import { decodeEntities, formatAge, formatCount, tokenizeLinks } from '../text';

describe('decodeEntities', () => {
  it.each([
    ['Tom &amp; Jerry', 'Tom & Jerry'],
    ['a &lt;b&gt; &quot;c&quot; &apos;d&apos;', 'a <b> "c" \'d\''],
    ['&#39;24 &#x41;', "'24 A"],
    ['&AMP;', '&'],
    ['&unknown; stays', '&unknown; stays'],
    ['&#0; &#x110000; stay', '&#0; &#x110000; stay'],
    ['no entities', 'no entities'],
    ['', ''],
  ])('decodes %j', (input, expected) => {
    expect(decodeEntities(input)).toBe(expected);
  });
});

describe('formatAge', () => {
  const now = 1_700_000_000;
  const age = (secondsAgo: number): string => formatAge(now - secondsAgo, now * 1000);

  it.each([
    [0, 'just now'],
    [59, 'just now'],
    [60, '1 min. ago'],
    [3599, '59 min. ago'],
    [3600, '1 hr. ago'],
    [86_399, '23 hr. ago'],
    [86_400, '1 day ago'],
    [2 * 86_400, '2 days ago'],
    [29 * 86_400, '29 days ago'],
    [30 * 86_400, '1 mo. ago'],
    [364 * 86_400, '12 mo. ago'],
    [365 * 86_400, '1 yr. ago'],
    [3 * 365 * 86_400, '3 yr. ago'],
  ])('%i seconds ago is %j', (seconds, expected) => {
    expect(age(seconds)).toBe(expected);
  });

  it('treats a future date as just now', () => {
    expect(age(-500)).toBe('just now');
  });

  it('defaults to the current time', () => {
    expect(formatAge(Math.trunc(Date.now() / 1000))).toBe('just now');
  });
});

describe('formatCount', () => {
  it.each([
    [0, '0'],
    [999, '999'],
    [1000, '1K'],
    [1234, '1.2K'],
    [9999, '10K'],
    [15_000, '15K'],
    [2_300_000, '2.3M'],
    [-5, '-5'],
  ])('formats %i as %j', (count, expected) => {
    expect(formatCount(count)).toBe(expected);
  });

  it('rolls 999999 over to 1M', () => {
    expect(formatCount(999_999)).toBe('1M');
  });
});

describe('tokenizeLinks', () => {
  it.each([
    ['plain text', [{ text: 'plain text' }]],
    ['', []],
    [
      'see [this](https://a.example/x) ok',
      [{ text: 'see ' }, { text: 'this', href: 'https://a.example/x' }, { text: ' ok' }],
    ],
    [
      'go to https://a.example/x.',
      [
        { text: 'go to ' },
        { text: 'https://a.example/x', href: 'https://a.example/x' },
        { text: '.' },
      ],
    ],
    [
      '(https://a.example/y), and!',
      [
        { text: '(' },
        { text: 'https://a.example/y', href: 'https://a.example/y' },
        { text: '), and!' },
      ],
    ],
    ['[home](/r/pics/)', [{ text: 'home', href: '/r/pics/' }]],
    ['[click](javascript:alert(1))', [{ text: '[click](javascript:alert(1))' }]],
    [
      '[a](https://x.example) [b](https://y.example)',
      [
        { text: 'a', href: 'https://x.example' },
        { text: ' ' },
        { text: 'b', href: 'https://y.example' },
      ],
    ],
  ])('tokenizes %j', (input, expected) => {
    expect(tokenizeLinks(input)).toEqual(expected);
  });
});
