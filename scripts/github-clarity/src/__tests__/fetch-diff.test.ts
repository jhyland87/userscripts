import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as FetchDiff from '../fetch-diff';
import { setPath, stubFetch } from './helpers';

interface Details {
  method: string;
  url: string;
  onload: (response: { status: number; responseText: string }) => void;
  onerror: () => void;
  ontimeout: () => void;
}

/** Install a `GM.xmlHttpRequest` that settles each request with `answer`. */
function stubXhr(answer: (details: Details) => void) {
  const mock = vi.fn(answer);
  Object.assign(gm, { xmlHttpRequest: mock });
  return mock;
}

const blocked = () => {
  const mock = vi.fn(async (_url: string) => {
    throw new TypeError('Failed to fetch');
  });
  vi.stubGlobal('fetch', mock);
  return mock;
};

// The module remembers a blocked fetch, so each test gets a fresh instance of
// it, and of the GM fake object it imports.
let fetchDiff: typeof FetchDiff.fetchDiff;
let gm: object;

beforeEach(async () => {
  vi.resetModules();
  ({ GM: gm } = await import('vite-plugin-monkey/dist/client'));
  ({ fetchDiff } = await import('../fetch-diff'));
  setPath('/o/r/pull/12');
});

afterEach(() => {
  Reflect.deleteProperty(gm, 'xmlHttpRequest');
});

describe('same-origin fetch', () => {
  it('returns the diff text', async () => {
    const fetchMock = stubFetch(() => new Response('the diff'));
    await expect(fetchDiff('/o/r/pull/12')).resolves.toBe('the diff');
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/o/r/pull/12.diff', {
      credentials: 'same-origin',
    });
  });

  it.each([404, 500])('rejects HTTP %i without asking the manager', async (status) => {
    stubFetch(() => new Response('', { status }));
    const xhr = stubXhr(() => {});
    await expect(fetchDiff('/o/r/pull/12')).rejects.toThrow(`HTTP ${status}`);
    expect(xhr).not.toHaveBeenCalled();
  });
});

describe('GM.xmlHttpRequest fallback', () => {
  beforeEach(() => {
    blocked();
  });

  it('requests the absolute URL and returns its text', async () => {
    const xhr = stubXhr(({ onload }) => {
      onload({ status: 200, responseText: 'from gm' });
    });
    await expect(fetchDiff('/o/r/pull/12')).resolves.toBe('from gm');
    expect(xhr.mock.calls[0]?.[0]).toMatchObject({
      method: 'GET',
      url: 'https://github.com/o/r/pull/12.diff',
    });
  });

  it.each<[string, (details: Details) => void, string]>([
    ['status 500', ({ onload }) => onload({ status: 500, responseText: '' }), 'HTTP 500'],
    ['status 199', ({ onload }) => onload({ status: 199, responseText: '' }), 'HTTP 199'],
    ['an error', ({ onerror }) => onerror(), 'network error'],
    ['a timeout', ({ ontimeout }) => ontimeout(), 'timed out'],
  ])('rejects on %s', async (_name, answer, message) => {
    stubXhr(answer);
    await expect(fetchDiff('/o/r/pull/12')).rejects.toThrow(message);
  });
});

describe('after a blocked pull request diff', () => {
  const ok = () => stubXhr(({ onload }) => onload({ status: 200, responseText: 'from gm' }));

  it('sends later pull request diffs straight to the manager', async () => {
    const fetchMock = blocked();
    const xhr = ok();
    await fetchDiff('/o/r/pull/12');
    await expect(fetchDiff('/o/r/pull/13')).resolves.toBe('from gm');
    await fetchDiff('/o/r/pull/14');
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/o/r/pull/12.diff']);
    expect(xhr).toHaveBeenCalledTimes(3);
  });

  it('still fetches commit and compare diffs from the page', async () => {
    const fetchMock = blocked();
    ok();
    await fetchDiff('/o/r/pull/12');
    fetchMock.mockImplementation(async () => new Response('commit diff') as never);
    await expect(fetchDiff('/o/r/commit/abc1234')).resolves.toBe('commit diff');
    await expect(fetchDiff('/o/r/compare/main...dev')).resolves.toBe('commit diff');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('does not skip the page fetch because a commit diff was blocked', async () => {
    const fetchMock = blocked();
    ok();
    await fetchDiff('/o/r/commit/abc1234');
    await fetchDiff('/o/r/pull/12');
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/o/r/commit/abc1234.diff',
      '/o/r/pull/12.diff',
    ]);
  });
});
