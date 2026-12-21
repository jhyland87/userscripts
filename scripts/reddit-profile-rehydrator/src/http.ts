import { GM } from 'vite-plugin-monkey/dist/client';
import { REQUEST_TIMEOUT_MS } from './config';

/** A non-2xx response from an archive. */
export class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
    this.name = 'HttpError';
  }
}

/**
 * GET a cross-origin JSON document through the userscript manager.
 * @param url - Absolute URL (its host must be listed in `@connect`).
 * @returns The parsed body.
 * @throws HttpError on a non-2xx status; Error on a network failure, timeout or invalid JSON.
 * @example
 * ```typescript
 * const body = await getJson('https://api.pullpush.io/reddit/search/comment/?author=spez');
 * ```
 */
export function getJson(url: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    void GM.xmlHttpRequest({
      method: 'GET',
      url,
      headers: { accept: 'application/json' },
      timeout: REQUEST_TIMEOUT_MS,
      onload: (response) => {
        if (response.status < 200 || response.status >= 300) {
          reject(new HttpError(response.status));
          return;
        }
        try {
          resolve(JSON.parse(response.responseText));
        } catch {
          // An HTML error page served with a 200.
          reject(new Error('Response was not JSON'));
        }
      },
      onerror: () => reject(new Error('Network error')),
      ontimeout: () => reject(new Error('Request timed out')),
    });
  });
}

/**
 * Ask a cross-origin server for a URL's status without downloading the body.
 * @param url - Absolute URL (its host must be listed in `@connect`).
 * @returns The HTTP status code.
 * @throws Error on a network failure or timeout.
 * @example
 * ```typescript
 * await headStatus('https://preview.redd.it/gone.jpg?width=108'); // 404
 * ```
 */
export function headStatus(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    void GM.xmlHttpRequest({
      method: 'HEAD',
      url,
      timeout: REQUEST_TIMEOUT_MS,
      onload: (response) => resolve(response.status),
      onerror: () => reject(new Error('Network error')),
      ontimeout: () => reject(new Error('Request timed out')),
    });
  });
}
