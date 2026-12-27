import { vi } from 'vitest';

export const SHA = '2b3037fe466d613f44c398ce7df1af6881032e2c';
export const OTHER_SHA = 'a'.repeat(40);

/** Code: +2 −1 in src/a.ts. Noise: +1 −1 in README.md. */
export const DIFF = [
  'diff --git a/src/a.ts b/src/a.ts',
  '@@ -1 +1,2 @@',
  '-old',
  '+new',
  '+more',
  'diff --git a/README.md b/README.md',
  '@@ -1 +1 @@',
  '-x',
  '+y',
  '',
].join('\n');

/** Point the happy-dom window at a github.com path. */
export function setPath(path: string): void {
  const { happyDOM } = window as unknown as { happyDOM: { setURL(url: string): void } };
  happyDOM.setURL(`https://github.com${path}`);
}

/**
 * Replace `fetch` with a mock that answers each `.diff` request with `respond(url)`.
 * GitHub's JSON changes route answers 404 (as on a classic host) and is not
 * recorded, so call counts are about diffs only; see pull-totals.test.ts for the route.
 */
export function stubFetch(respond: (url: string) => Response = () => new Response(DIFF)) {
  const mock = vi.fn(async (url: string, _init?: RequestInit) => respond(url));
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) =>
    url.endsWith('/changes') ? new Response('', { status: 404 }) : mock(url, init),
  );
  return mock;
}

/** Reports every observed element as on screen, immediately. */
export function stubIntersectionObserver(): void {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(
        private readonly callback: (
          entries: Array<{ isIntersecting: boolean; target: Element }>,
        ) => void,
      ) {}
      observe(target: Element): void {
        this.callback([{ isIntersecting: true, target }]);
      }
      unobserve(): void {}
      disconnect(): void {}
    },
  );
}

/** A clean page, storage and URL. */
export function resetPage(path = '/'): void {
  document.body.innerHTML = '';
  document.documentElement.className = '';
  localStorage.clear();
  setPath(path);
}

/** Let pending promise chains finish. */
export const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));
