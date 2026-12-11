import { describe, expect, it } from 'vitest';
import { matchPatternToRegExp, urlMatches } from '../match';

describe('matchPatternToRegExp', () => {
  it('matches an exact host with a path wildcard', () => {
    const re = matchPatternToRegExp('https://wwd.com/*');
    expect(re.test('https://wwd.com/')).toBe(true);
    expect(re.test('https://wwd.com/fashion/a?b=1')).toBe(true);
    expect(re.test('https://www.wwd.com/')).toBe(false);
  });

  it('treats dots in the host literally', () => {
    expect(matchPatternToRegExp('https://wwd.com/*').test('https://wwdxcom/')).toBe(false);
  });

  it('*.domain matches the bare domain and any subdomain', () => {
    const re = matchPatternToRegExp('https://*.nikkei.com/*');
    expect(re.test('https://nikkei.com/a')).toBe(true);
    expect(re.test('https://asia.nikkei.com/a')).toBe(true);
    expect(re.test('https://a.b.nikkei.com/a')).toBe(true);
    expect(re.test('https://evilnikkei.com/a')).toBe(false);
    expect(re.test('https://nikkei.com.evil.test/a')).toBe(false);
  });

  it('* scheme matches http and https', () => {
    const re = matchPatternToRegExp('*://example.com/*');
    expect(re.test('http://example.com/')).toBe(true);
    expect(re.test('https://example.com/')).toBe(true);
  });

  it('honours literal path segments', () => {
    const re = matchPatternToRegExp('https://example.com/news/*');
    expect(re.test('https://example.com/news/a')).toBe(true);
    expect(re.test('https://example.com/other/a')).toBe(false);
  });

  it('rejects invalid patterns', () => {
    expect(() => matchPatternToRegExp('example.com')).toThrow(/Invalid @match/);
    expect(() => matchPatternToRegExp('https://example.com')).toThrow(/Invalid @match/);
    expect(() => matchPatternToRegExp('https:///path')).toThrow(/Invalid @match/);
  });
});

describe('urlMatches', () => {
  it('ignores fragments and tests any pattern', () => {
    expect(urlMatches(['https://a.com/*', 'https://b.com/*'], 'https://b.com/x#frag')).toBe(true);
  });

  it('is scheme sensitive', () => {
    expect(urlMatches(['https://a.com/*'], 'http://a.com/')).toBe(false);
  });

  it('returns false for unparseable URLs', () => {
    expect(urlMatches(['https://a.com/*'], 'not a url')).toBe(false);
  });
});
