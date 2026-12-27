import { getPath, isRecord, isString } from '@userscripts/lib/guards';

// GitHub's React pages ship their initial data as JSON in this element.
const EMBEDDED = '[data-target="react-app.embeddedData"]';
const FULL_SHA = /^[0-9a-f]{40}$/;
const HEAD_SHA_FIELD = /"(?:headSha|headOid|headRefOid)":"([0-9a-f]{40})"/;

/** What one embedded-data element yields; parsed once per element. */
interface EmbeddedInfo {
  readonly headSha: string;
  readonly listShas: Map<string, string>;
}

const cache = new WeakMap<Element, EmbeddedInfo>();

/**
 * Whether a value is a full 40-character commit SHA.
 * @param value - Anything.
 * @returns `true` for a lowercase 40-hex string.
 * @example
 * ```typescript
 * isSha('2b3037fe466d613f44c398ce7df1af6881032e2c'); // true
 * isSha('2b3037f'); // false
 * ```
 */
export function isSha(value: unknown): value is string {
  return isString(value) && FULL_SHA.test(value);
}

/**
 * Head SHA from the React Commits tab payload: its channel is base64
 * `{"c":"repo:N:commit:<sha>"}` followed by `--signature`.
 * @param data - The parsed embedded data.
 * @returns The SHA, or `''`.
 */
function commitsRouteSha(data: unknown): string {
  const route = getPath(data, 'payload', 'pullRequestsCommitsRoute');
  const channel = getPath(route, 'metadata', 'commitHeadShaChannel');
  if (!isString(channel)) return '';
  try {
    return /commit:([0-9a-f]{40})/.exec(atob(channel.split('--')[0] ?? ''))?.[1] ?? '';
  } catch {
    return '';
  }
}

/**
 * Collect `/owner/repo/pull/N` → head SHA from every pull request object in
 * the data, wherever it sits.
 * @param value - The data, or any part of it.
 * @param out - Map to fill.
 */
function collectListShas(value: unknown, out: Map<string, string>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectListShas(item, out);
    return;
  }
  if (!isRecord(value)) return;
  const { number, headSha, repoNameWithOwner } = value;
  if (typeof number === 'number' && isSha(headSha) && isString(repoNameWithOwner)) {
    out.set(`/${repoNameWithOwner}/pull/${number}`, headSha);
  }
  for (const child of Object.values(value)) collectListShas(child, out);
}

/**
 * Read and cache what the page's embedded data says about head commits.
 * @returns The info; empty when the page has no (valid) embedded data.
 */
function embeddedInfo(): EmbeddedInfo {
  const element = document.querySelector(EMBEDDED);
  if (!element) return { headSha: '', listShas: new Map() };
  const cached = cache.get(element);
  if (cached) return cached;
  const text = element.textContent ?? '';
  const listShas = new Map<string, string>();
  let headSha = HEAD_SHA_FIELD.exec(text)?.[1] ?? '';
  try {
    const data: unknown = JSON.parse(text);
    headSha = commitsRouteSha(data) || headSha;
    collectListShas(data, listShas);
  } catch {
    // Not JSON: keep whatever the text match found.
  }
  const info = { headSha, listShas };
  cache.set(element, info);
  return info;
}

/**
 * The open pull request's head SHA according to the embedded data.
 * @returns The SHA, or `''` when the page does not embed it.
 */
export function embeddedHeadSha(): string {
  return embeddedInfo().headSha;
}

/**
 * A listed pull request's head SHA according to the embedded data.
 * @param base - `/owner/repo/pull/N`.
 * @returns The SHA, or `''` when unknown.
 */
export function embeddedListSha(base: string): string {
  return embeddedInfo().listShas.get(base) ?? '';
}
