/** A piece of body text: plain, or a link. */
export interface TextToken {
  readonly text: string;
  /** Present on links; always `http(s)` or site-relative. */
  readonly href?: string;
}

const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** A markdown link, or a bare URL (trailing punctuation left out). */
const LINK =
  /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]*)\)|https?:\/\/[^\s<>\])]*[^\s<>\]).,;:!?'"]/g;

/** Age units from largest to smallest: seconds per unit, then Reddit's label for it. */
const AGE_UNITS: ReadonlyArray<readonly [number, string]> = [
  [365 * 86_400, 'yr.'],
  [30 * 86_400, 'mo.'],
  [86_400, 'day'],
  [3600, 'hr.'],
  [60, 'min.'],
];

/**
 * Decode the HTML entities Reddit's API leaves in titles and bodies.
 * @param text - Text from an API response.
 * @returns The text with named and numeric entities replaced.
 * @example
 * ```typescript
 * decodeEntities('Tom &amp; Jerry &#39;24 &lt;3'); // "Tom & Jerry '24 <3"
 * ```
 */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
    if (!body.startsWith('#')) return ENTITIES[body.toLowerCase()] ?? whole;
    const hex = body[1]?.toLowerCase() === 'x';
    const code = hex ? Number.parseInt(body.slice(2), 16) : Number(body.slice(1));
    return Number.isInteger(code) && code > 0 && code <= 0x10ffff
      ? String.fromCodePoint(code)
      : whole;
  });
}

/**
 * Describe how long ago something happened, the way Reddit's feed does.
 * @param createdUtc - Seconds since the epoch.
 * @param nowMs - Current time in ms.
 * @returns E.g. `'3 days ago'`, `'2 yr. ago'`, `'just now'`.
 * @example
 * ```typescript
 * formatAge(1_700_000_000, 1_700_000_000_000 + 2 * 86_400_000); // '2 days ago'
 * ```
 */
export function formatAge(createdUtc: number, nowMs = Date.now()): string {
  const seconds = Math.max(0, Math.trunc(nowMs / 1000) - createdUtc);
  for (const [size, label] of AGE_UNITS) {
    if (seconds < size) continue;
    const count = Math.floor(seconds / size);
    return `${count} ${label === 'day' && count !== 1 ? 'days' : label} ago`;
  }
  return 'just now';
}

/**
 * Shorten a score or comment count the way Reddit does.
 * @param count - The number.
 * @returns E.g. `'999'`, `'1.2K'`, `'15K'`, `'2.3M'`.
 * @example
 * ```typescript
 * formatCount(1234); // '1.2K'
 * ```
 */
export function formatCount(count: number): string {
  const size = Math.abs(count);
  if (size < 1000) return String(count);
  const [divisor, suffix] = size < 999_500 ? [1000, 'K'] : [1_000_000, 'M'];
  const scaled = count / divisor;
  const text = Math.abs(scaled) < 10 ? scaled.toFixed(1).replace(/\.0$/, '') : scaled.toFixed(0);
  return `${text}${suffix}`;
}

/**
 * Split body text into plain runs and links (markdown links and bare URLs).
 * @param text - One paragraph, entities already decoded.
 * @returns The tokens in order.
 * @example
 * ```typescript
 * tokenizeLinks('see [this](https://a.example/x) ok');
 * // [{ text: 'see ' }, { text: 'this', href: 'https://a.example/x' }, { text: ' ok' }]
 * ```
 */
export function tokenizeLinks(text: string): TextToken[] {
  const tokens: TextToken[] = [];
  let index = 0;
  for (const match of text.matchAll(LINK)) {
    if (match.index > index) tokens.push({ text: text.slice(index, match.index) });
    const [whole, label, target] = match;
    tokens.push({ text: label ?? whole, href: target ?? whole });
    index = match.index + whole.length;
  }
  if (index < text.length) tokens.push({ text: text.slice(index) });
  return tokens;
}
