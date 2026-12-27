import { describe, expect, it } from 'vitest';
import {
  diffPagePath,
  hasFileDiffs,
  isFilesTab,
  isImmutableDiff,
  isPullList,
  prBase,
  pullLinkBase,
} from '../routes';

const SHA = 'abc1234';
const FULL = '2b3037fe466d613f44c398ce7df1af6881032e2c';

describe('prBase', () => {
  it.each([
    ['/o/r/pull/12', '/o/r/pull/12'],
    ['/o/r/pull/12/commits', '/o/r/pull/12'],
    ['/o/r/pull/12/files', '/o/r/pull/12'],
    ['/o/r/issues/3', undefined],
    ['/o/r/pulls', undefined],
    ['/o/r/pull/new', undefined],
    ['', undefined],
  ])('%s → %s', (path, expected) => {
    expect(prBase(path)).toBe(expected);
  });
});

describe('isFilesTab', () => {
  it.each([
    ['/o/r/pull/12/files', true],
    ['/o/r/pull/12/files/', true],
    ['/o/r/pull/12/changes', true],
    [`/o/r/pull/12/changes/${SHA}`, false],
    [`/o/r/pull/12/files/${SHA}`, false],
    ['/o/r/pull/12', false],
    ['/o/r/commit/abc1234', false],
  ])('%s → %s', (path, expected) => {
    expect(isFilesTab(path)).toBe(expected);
  });
});

describe('diffPagePath', () => {
  it.each([
    [`/o/r/commit/${SHA}`, `/o/r/commit/${SHA}`],
    [`/o/r/commit/${FULL}`, `/o/r/commit/${FULL}`],
    ['/o/r/compare/main...dev', '/o/r/compare/main...dev'],
    ['/o/r/compare/release/1.0...feature/x', '/o/r/compare/release/1.0...feature/x'],
    [`/o/r/pull/12/commits/${SHA}`, `/o/r/commit/${SHA}`],
    [`/o/r/pull/12/changes/${FULL}`, `/o/r/commit/${FULL}`],
    ['/o/r/commit/abc', undefined],
    ['/o/r/commit/nothex12', undefined],
    ['/o/r/commits/main', undefined],
    ['/o/r/compare', undefined],
    ['/o/r/pull/12', undefined],
    ['/o/r/pull/12/files', undefined],
    ['/o/r/pull/12/commits', undefined],
  ])('%s → %s', (path, expected) => {
    expect(diffPagePath(path)).toBe(expected);
  });
});

describe('hasFileDiffs', () => {
  it.each([
    ['/o/r/pull/12/files', true],
    ['/o/r/pull/12/changes', true],
    [`/o/r/commit/${SHA}`, true],
    [`/o/r/pull/12/commits/${SHA}`, true],
    ['/o/r/compare/a...b', true],
    ['/o/r/pull/12', false],
    ['/o/r/pulls', false],
  ])('%s → %s', (path, expected) => {
    expect(hasFileDiffs(path)).toBe(expected);
  });
});

describe('isPullList', () => {
  it.each([
    ['/o/r/pulls', true],
    ['/o/r/pulls/', true],
    ['/pulls', true],
    ['/o/r/pull/1', false],
    ['/o/r/pulls/someone', false],
    ['/', false],
  ])('%s → %s', (path, expected) => {
    expect(isPullList(path)).toBe(expected);
  });
});

describe('isImmutableDiff', () => {
  it.each([
    [`/o/r/commit/${SHA}`, true],
    [`/o/r/compare/${FULL}...${FULL}`, true],
    [`/o/r/compare/${FULL}..${FULL}`, true],
    ['/o/r/compare/main...dev', false],
    [`/o/r/compare/main...${FULL}`, false],
    [`/o/r/compare/${SHA}...${SHA}`, false],
  ])('%s → %s', (path, expected) => {
    expect(isImmutableDiff(path)).toBe(expected);
  });
});

describe('pullLinkBase', () => {
  const origin = 'https://github.com';

  it.each([
    ['/o/r/pull/7', '/o/r/pull/7'],
    ['https://github.com/o/r/pull/7', '/o/r/pull/7'],
    ['/o/r/pull/7?tab=1#top', '/o/r/pull/7'],
    ['/o/r/pull/7/checks', undefined],
    ['/o/r/issues/7', undefined],
    ['', undefined],
    ['http://[bad', undefined],
  ])('%s → %s', (href, expected) => {
    expect(pullLinkBase(href, origin)).toBe(expected);
  });
});
