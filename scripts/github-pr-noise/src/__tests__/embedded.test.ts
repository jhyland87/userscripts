import { beforeEach, describe, expect, it } from 'vitest';
import { embeddedHeadSha, embeddedListSha, isSha } from '../embedded';

const SHA = '2b3037fe466d613f44c398ce7df1af6881032e2c';
const OTHER = 'a'.repeat(40);

/** Replace the page's embedded data with a new element (results are cached per element). */
function embed(text: string): HTMLScriptElement {
  const script = document.createElement('script');
  script.type = 'application/json';
  script.dataset.target = 'react-app.embeddedData';
  script.textContent = text;
  document.body.replaceChildren(script);
  return script;
}

const pull = (number: unknown, headSha: unknown, repoNameWithOwner: unknown = 'o/r') => ({
  number,
  headSha,
  repoNameWithOwner,
});

const commitsRoute = (channel: unknown) => ({
  payload: { pullRequestsCommitsRoute: { metadata: { commitHeadShaChannel: channel } } },
});

beforeEach(() => {
  document.body.replaceChildren();
});

describe('isSha', () => {
  it.each<[unknown, boolean]>([
    [SHA, true],
    ['2b3037f', false],
    [SHA.toUpperCase(), false],
    [`${SHA}0`, false],
    ['g'.repeat(40), false],
    ['', false],
    [undefined, false],
    [123, false],
  ])('%s → %s', (value, expected) => {
    expect(isSha(value)).toBe(expected);
  });
});

describe('embeddedHeadSha', () => {
  it('is empty without embedded data', () => {
    expect(embeddedHeadSha()).toBe('');
  });

  it.each(['headSha', 'headOid', 'headRefOid'])('reads %s', (field) => {
    embed(JSON.stringify({ payload: { pullRequest: { [field]: SHA } } }));
    expect(embeddedHeadSha()).toBe(SHA);
  });

  it('prefers the commits tab channel', () => {
    const channel = `${btoa(JSON.stringify({ c: `repo:1:commit:${SHA}` }))}--signature`;
    embed(JSON.stringify({ headSha: OTHER, ...commitsRoute(channel) }));
    expect(embeddedHeadSha()).toBe(SHA);
  });

  it.each<[string, unknown]>([
    ['undecodable', '!!!--sig'],
    ['without a commit', btoa('{"c":"repo:1"}')],
    ['not a string', 5],
  ])('falls back to the field when the channel is %s', (_name, channel) => {
    embed(JSON.stringify({ headSha: OTHER, ...commitsRoute(channel) }));
    expect(embeddedHeadSha()).toBe(OTHER);
  });

  it('still matches the field in invalid JSON', () => {
    embed(`{"headSha":"${SHA}",`);
    expect(embeddedHeadSha()).toBe(SHA);
  });

  it.each(['', '{}', 'null', '{"headSha":"abc1234"}'])('is empty for %j', (text) => {
    embed(text);
    expect(embeddedHeadSha()).toBe('');
  });

  it('caches per element', () => {
    const script = embed(JSON.stringify({ headSha: SHA }));
    expect(embeddedHeadSha()).toBe(SHA);
    script.textContent = JSON.stringify({ headSha: OTHER });
    expect(embeddedHeadSha()).toBe(SHA);
    embed(script.textContent);
    expect(embeddedHeadSha()).toBe(OTHER);
  });
});

describe('embeddedListSha', () => {
  it('finds pull requests nested anywhere', () => {
    embed(
      JSON.stringify({
        payload: {
          a: { b: { results: [{ node: pull(1, SHA) }, { node: pull(2, OTHER, 'x/y') }] } },
        },
      }),
    );
    expect(embeddedListSha('/o/r/pull/1')).toBe(SHA);
    expect(embeddedListSha('/x/y/pull/2')).toBe(OTHER);
    expect(embeddedListSha('/o/r/pull/2')).toBe('');
  });

  it.each([
    ['a string number', pull('1', SHA)],
    ['a short SHA', pull(1, 'abc1234')],
    ['no repository', pull(1, SHA, null)],
  ])('ignores an entry with %s', (_name, entry) => {
    embed(JSON.stringify([entry]));
    expect(embeddedListSha('/o/r/pull/1')).toBe('');
  });

  it('is empty without embedded data or for invalid JSON', () => {
    expect(embeddedListSha('/o/r/pull/1')).toBe('');
    embed('{oops');
    expect(embeddedListSha('/o/r/pull/1')).toBe('');
  });
});
