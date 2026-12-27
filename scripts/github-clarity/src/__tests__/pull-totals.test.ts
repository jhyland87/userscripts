import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DIFF, resetPage } from './helpers';

const json = (body: unknown): Response =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });

const route = (diffSummaries: unknown): unknown => ({
  payload: { pullRequestsChangesRoute: { diffSummaries } },
});

const SUMMARIES = [
  { path: 'src/a.ts', linesAdded: 5, linesDeleted: 2, changeType: 'MODIFIED' },
  { path: 'src/b.ts', linesAdded: 1, linesDeleted: 0, changeType: 'RENAMED' },
  { path: 'docs/README.md', linesAdded: 7, linesDeleted: 3, changeType: 'MODIFIED' },
];

const TOTALS = {
  code: { add: 6, del: 2, files: 2 },
  noise: { add: 7, del: 3, files: 1 },
};

// The totals of the DIFF fixture, i.e. what the fallback yields.
const DIFF_TOTALS = {
  code: { add: 2, del: 1, files: 1 },
  noise: { add: 1, del: 1, files: 1 },
};

/** Stub fetch: `changes` answers the JSON route, everything else gets the diff. */
function stub(changes: () => Response | Promise<Response>) {
  const mock = vi.fn(async (url: string, _init?: RequestInit) =>
    url.endsWith('/changes') ? changes() : new Response(DIFF),
  );
  vi.stubGlobal('fetch', mock);
  return mock;
}

const urls = (mock: ReturnType<typeof stub>): string[] => mock.mock.calls.map(([url]) => url);

beforeEach(() => {
  vi.resetModules();
  resetPage('/o/r/pulls');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('totalsFromSummaries', () => {
  it('splits the per-file counts into code and noise', async () => {
    const { totalsFromSummaries } = await import('../pull-totals');
    expect(totalsFromSummaries(SUMMARIES)).toEqual(TOTALS);
  });

  it('counts an empty list as no changes', async () => {
    const { totalsFromSummaries } = await import('../pull-totals');
    expect(totalsFromSummaries([])).toEqual({
      code: { add: 0, del: 0, files: 0 },
      noise: { add: 0, del: 0, files: 0 },
    });
  });

  it.each<[string, unknown]>([
    ['undefined', undefined],
    ['an object', { path: 'a' }],
    ['a list of strings', ['a.ts']],
    ['a missing path', [{ linesAdded: 1, linesDeleted: 1 }]],
    ['string counts', [{ path: 'a.ts', linesAdded: '1', linesDeleted: 1 }]],
    ['a missing count', [{ path: 'a.ts', linesAdded: 1 }]],
  ])('rejects %s', async (_name, value) => {
    const { totalsFromSummaries } = await import('../pull-totals');
    expect(totalsFromSummaries(value)).toBeUndefined();
  });
});

describe('fetchPullTotals', () => {
  it('uses the JSON changes route and never downloads the diff', async () => {
    const mock = stub(() => json(route(SUMMARIES)));
    const { fetchPullTotals } = await import('../pull-totals');
    expect(await fetchPullTotals('/o/r/pull/12')).toEqual(TOTALS);
    expect(urls(mock)).toEqual(['/o/r/pull/12/changes']);
    expect(mock.mock.calls[0]?.[1]).toMatchObject({
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
  });

  it.each<[string, () => Response]>([
    ['a 404', () => new Response('', { status: 404 })],
    ['an HTML page', () => new Response('<html>', { headers: { 'content-type': 'text/html' } })],
    ['JSON without summaries', () => json({ payload: {} })],
    ['malformed summaries', () => json(route([{ path: 1 }]))],
  ])('falls back to the diff on %s and stops asking the route', async (_name, changes) => {
    const mock = stub(changes);
    const { fetchPullTotals } = await import('../pull-totals');
    expect(await fetchPullTotals('/o/r/pull/12')).toEqual(DIFF_TOTALS);
    expect(await fetchPullTotals('/o/r/pull/13')).toEqual(DIFF_TOTALS);
    expect(urls(mock)).toEqual(['/o/r/pull/12/changes', '/o/r/pull/12.diff', '/o/r/pull/13.diff']);
  });

  it('falls back on a network error but tries the route again next time', async () => {
    let fail = true;
    const mock = stub(() => {
      if (fail) throw new TypeError('offline');
      return json(route(SUMMARIES));
    });
    const { fetchPullTotals } = await import('../pull-totals');
    expect(await fetchPullTotals('/o/r/pull/12')).toEqual(DIFF_TOTALS);
    fail = false;
    expect(await fetchPullTotals('/o/r/pull/13')).toEqual(TOTALS);
    expect(urls(mock)).toEqual([
      '/o/r/pull/12/changes',
      '/o/r/pull/12.diff',
      '/o/r/pull/13/changes',
    ]);
  });

  it('rejects when neither source loads', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    const { fetchPullTotals } = await import('../pull-totals');
    await expect(fetchPullTotals('/o/r/pull/12')).rejects.toThrow('HTTP 500');
  });
});
