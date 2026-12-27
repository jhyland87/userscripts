import { GM } from 'vite-plugin-monkey/dist/client';

/**
 * Fetch text through the userscript manager, which is not bound by the page's CORS rules.
 * @param url - Absolute URL.
 * @returns The response body.
 * @throws Error on a network failure or a non-2xx status.
 */
function gmFetchText(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    void GM.xmlHttpRequest({
      method: 'GET',
      url,
      onload: (response) => {
        if (response.status >= 200 && response.status < 300) resolve(response.responseText);
        else reject(new Error(`HTTP ${response.status}`));
      },
      onerror: () => {
        reject(new Error('network error'));
      },
      ontimeout: () => {
        reject(new Error('timed out'));
      },
    });
  });
}

/**
 * Fetch the unified diff of a pull request, commit or compare range.
 *
 * GitHub Enterprise Server serves `.diff` itself. On github.com a pull request's
 * `.diff` redirects to another host that page scripts may not read, so a failed
 * same-origin fetch is retried through `GM.xmlHttpRequest`.
 * @param path - Page path without the `.diff` suffix, e.g. `/owner/repo/pull/12`.
 * @returns The diff text.
 * @throws Error when the diff cannot be loaded.
 * @example
 * ```typescript
 * const text = await fetchDiff('/owner/repo/pull/12');
 * ```
 */
export async function fetchDiff(path: string): Promise<string> {
  const url = `${path}.diff`;
  let response: Response | undefined;
  try {
    response = await fetch(url, { credentials: 'same-origin' });
  } catch {
    // A cross-origin redirect was blocked; only the manager can follow it.
  }
  if (!response) return gmFetchText(new URL(url, location.origin).href);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}
