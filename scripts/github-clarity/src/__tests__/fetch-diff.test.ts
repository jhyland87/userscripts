import { GM } from 'vite-plugin-monkey/dist/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchDiff } from '../fetch-diff';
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
  Object.assign(GM, { xmlHttpRequest: mock });
  return mock;
}

const blocked = (): void => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }),
  );
};

beforeEach(() => {
  setPath('/o/r/pull/12');
});

afterEach(() => {
  Reflect.deleteProperty(GM, 'xmlHttpRequest');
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
  beforeEach(blocked);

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
