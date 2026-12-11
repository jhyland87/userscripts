import { getPath, isString } from '@userscripts/lib/guards';
import { GM } from 'vite-plugin-monkey/dist/client';
import { REQUEST_TIMEOUT_MS } from './config';

/** Extra parts of a {@link gmRequest}. */
export interface RequestOptions {
  readonly headers?: Readonly<Record<string, string>>;
  /** Sent as a JSON body. */
  readonly data?: unknown;
}

/**
 * The message for a failed response: the API's own `error.message` when the body has one.
 * @param status - HTTP status code.
 * @param responseText - Raw response body.
 * @returns The error message.
 * @example
 * ```typescript
 * getErrorMessage(429, '{"error":{"message":"Slow down"}}'); // 'Slow down'
 * getErrorMessage(500, '<html>'); // 'HTTP 500'
 * ```
 */
export function getErrorMessage(status: number, responseText: string): string {
  const fallback = `HTTP ${status}`;
  try {
    const message = getPath(JSON.parse(responseText), 'error', 'message');
    return isString(message) ? message : fallback;
  } catch {
    // Not JSON (an HTML error page, an empty body).
    return fallback;
  }
}

/** A non-2xx response from claude.ai or the Anthropic API. */
export class ClaudeError extends Error {
  constructor(
    readonly status: number,
    responseText: string,
  ) {
    super(getErrorMessage(status, responseText));
    this.name = 'ClaudeError';
  }
}

/**
 * Send a cross-origin JSON request through the userscript manager.
 * @param method - HTTP method.
 * @param url - Absolute URL (its host must be listed in `@connect`).
 * @param options - Headers and JSON body.
 * @returns The response body text.
 * @throws ClaudeError on a non-2xx status; Error on a network failure or timeout.
 * @example
 * ```typescript
 * const body = await gmRequest('GET', 'https://claude.ai/api/organizations');
 * ```
 */
export function gmRequest(
  method: 'GET' | 'POST' | 'DELETE',
  url: string,
  { headers = {}, data }: RequestOptions = {},
): Promise<string> {
  return new Promise((resolve, reject) => {
    void GM.xmlHttpRequest({
      method,
      url,
      headers: { 'content-type': 'application/json', accept: '*/*', ...headers },
      ...(data !== undefined && { data: JSON.stringify(data) }),
      timeout: REQUEST_TIMEOUT_MS,
      onload: (response) => {
        if (response.status >= 200 && response.status < 300) {
          resolve(response.responseText);
          return;
        }
        reject(new ClaudeError(response.status, response.responseText));
      },
      onerror: () => reject(new Error('Network error')),
      ontimeout: () => reject(new Error('Request timed out')),
    });
  });
}
