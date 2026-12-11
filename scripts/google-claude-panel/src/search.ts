import { QUESTION_STARTERS, WEB_RESULTS_MODE } from './config';

/**
 * The URL to redirect a plain search to so Google shows the "Web" tab (no AI Overview).
 * @param href - The current page URL.
 * @returns The same URL with `udm=14`, or `undefined` when the search already picks a tab.
 * @example
 * ```typescript
 * getRedirectUrl('https://www.google.com/search?q=cats'); // 'https://www.google.com/search?q=cats&udm=14'
 * getRedirectUrl('https://www.google.com/search?q=cats&udm=2'); // undefined
 * ```
 */
export function getRedirectUrl(href: string): string | undefined {
  const url = new URL(href);
  if (url.searchParams.has('udm') || url.searchParams.has('tbm')) return undefined;
  url.searchParams.set('udm', WEB_RESULTS_MODE);
  return url.href;
}

/**
 * The search query to answer. Images, News, Videos and other tabs get no panel.
 * @param href - The current page URL.
 * @returns The trimmed query, or `undefined` off the "Web" tab or with no query.
 * @example
 * ```typescript
 * getSearchQuery('https://www.google.com/search?q=+cats+&udm=14'); // 'cats'
 * getSearchQuery('https://www.google.com/search?q=cats&udm=2'); // undefined
 * ```
 */
export function getSearchQuery(href: string): string | undefined {
  const { searchParams } = new URL(href);
  if (searchParams.get('udm') !== WEB_RESULTS_MODE) return undefined;
  return searchParams.get('q')?.trim() || undefined;
}

/**
 * Whether a search query reads as a question: it ends with `?`, or starts with
 * a question word or auxiliary verb ("how", "is", "can", …), contractions
 * included ("what's", "isn't", "can't").
 * @param query - The search query.
 * @returns `true` for a question.
 * @example
 * ```typescript
 * isQuestion('How does this work'); // true
 * isQuestion('Is it raining?'); // true
 * isQuestion("what's the capital of France"); // true
 * isQuestion('Close the door.'); // false
 * ```
 */
export function isQuestion(query: string): boolean {
  const text = query.trim().toLowerCase();
  if (!text) return false;
  if (text.endsWith('?')) return true;
  const [first = ''] = text.split(/\s+/);
  const word = first.replace(/’/g, "'").replace(/[^a-z']/g, '');
  // "what's" -> "what", "can't" -> "can", "isn't" -> "is".
  const forms = [word, word.replace(/'[a-z]*$/, ''), word.replace(/n't$/, '')];
  return forms.some((form) => QUESTION_STARTERS.has(form));
}
