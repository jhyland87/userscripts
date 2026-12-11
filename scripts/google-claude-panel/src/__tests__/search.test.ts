import { describe, expect, it } from 'vitest';
import { getRedirectUrl, getSearchQuery, isQuestion } from '../search';

const SEARCH = 'https://www.google.com/search';

describe('getRedirectUrl', () => {
  it('adds udm=14 to a plain search', () => {
    expect(getRedirectUrl(`${SEARCH}?q=cats`)).toBe(`${SEARCH}?q=cats&udm=14`);
  });

  it.each([
    ['already on the Web tab', '?q=cats&udm=14'],
    ['another udm tab', '?q=cats&udm=2'],
    ['a tbm tab', '?q=cats&tbm=isch'],
  ])('leaves %s alone', (_label, search) => {
    expect(getRedirectUrl(`${SEARCH}${search}`)).toBeUndefined();
  });
});

describe('getSearchQuery', () => {
  it.each([
    ['?q=cats&udm=14', 'cats'],
    ['?q=+two+words+&udm=14', 'two words'],
    ['?q=cats&udm=2', undefined],
    ['?q=cats', undefined],
    ['?q=+&udm=14', undefined],
    ['?udm=14', undefined],
  ])('%s -> %s', (search, expected) => {
    expect(getSearchQuery(`${SEARCH}${search}`)).toBe(expected);
  });
});

describe('isQuestion', () => {
  it.each([
    ['How does this work', true],
    ['Is it raining?', true],
    ['best pizza near me?', true],
    ['  WHAT time is it  ', true],
    ["what's the capital of France", true],
    ['isn’t pluto a planet', true],
    ["can't sleep at night", true],
    ["won't my car start", true],
    ["don't stop believin lyrics", true],
    ['"why" lyrics', true],
    ['Close the door.', false],
    ['isotope table', false],
    ['weather boston', false],
    ['', false],
    ['   ', false],
  ])('%j -> %s', (query, expected) => {
    expect(isQuestion(query)).toBe(expected);
  });
});
