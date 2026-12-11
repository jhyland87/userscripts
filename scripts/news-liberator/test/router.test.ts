import { afterEach, describe, expect, it, vi } from 'vitest';
import { findMatchingSites, runSite } from '../src/router';
import type { Site } from '../src/types';
import { log } from '@userscripts/lib/log';

const make = (name: string, matches: string[], run: Site['run'] = () => {}): Site => ({
  name,
  matches,
  run,
});

afterEach(() => vi.restoreAllMocks());

describe('findMatchingSites', () => {
  const a = make('a', ['https://a.com/*']);
  const b = make('b', ['https://*.b.com/*', 'https://other.com/*']);

  it('returns only matching sites, in order', () => {
    expect(findMatchingSites([a, b], 'https://www.b.com/x')).toEqual([b]);
    expect(findMatchingSites([a, b], 'https://other.com/')).toEqual([b]);
    expect(findMatchingSites([a, b], 'https://a.com/')).toEqual([a]);
  });

  it('returns nothing when no site matches', () => {
    expect(findMatchingSites([a, b], 'https://c.com/')).toEqual([]);
  });

  it('can return several sites for one URL', () => {
    const also = make('also', ['https://a.com/*']);
    expect(findMatchingSites([a, also], 'https://a.com/')).toEqual([a, also]);
  });
});

describe('runSite', () => {
  it('runs the site synchronously up to its first await', () => {
    const run = vi.fn();
    void runSite(make('s', ['https://s.com/*'], run));
    expect(run).toHaveBeenCalledOnce();
  });

  it('logs sync and async failures instead of throwing', async () => {
    const error = vi.spyOn(log, 'error').mockImplementation(() => {});
    await runSite(
      make('sync', ['https://s.com/*'], () => {
        throw new Error('boom');
      }),
    );
    await runSite(make('async', ['https://s.com/*'], () => Promise.reject(new Error('boom'))));
    expect(error).toHaveBeenCalledTimes(2);
  });
});
