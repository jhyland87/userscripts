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

const PULL_PATH = /\/pull\/\d+$/;

// Set once the page's own fetch of a pull request diff has been blocked, so
// later pull request diffs on this page go straight to the manager.
let pullFetchBlocked = false;

/**
 * Fetch the unified diff of a pull request, commit or compare range.
 *
 * GitHub Enterprise Server serves every `.diff` itself. github.com redirects a
 * pull request's `.diff` to another host, which its Content-Security-Policy
 * stops page scripts from reaching, so that request is retried through
 * `GM.xmlHttpRequest`. After the first such block, pull request diffs skip the
 * page fetch; commit and compare diffs are not redirected and always use it.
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
  const isPull = PULL_PATH.test(path);
  let response: Response | undefined;
  if (!(isPull && pullFetchBlocked)) {
    try {
      response = await fetch(url, { credentials: 'same-origin' });
    } catch {
      // The redirect was blocked; only the manager can follow it.
      pullFetchBlocked ||= isPull;
    }
  }
  if (!response) return gmFetchText(new URL(url, location.origin).href);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}
