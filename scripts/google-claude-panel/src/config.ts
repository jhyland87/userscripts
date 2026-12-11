/** Origin of the claude.ai web app. */
export const CLAUDE_URL = 'https://claude.ai';

/** This script's README on GitHub, opened from the version in the panel footer. */
export const README_URL =
  'https://github.com/jhyland87/userscripts/tree/main/scripts/google-claude-panel#readme';

/** Base URL of the Anthropic API. */
export const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1';

export const ANTHROPIC_VERSION = '2023-06-01';

/** Model family picked when no model ID is set. */
export const PREFERRED_MODEL_FAMILY = 'sonnet';

export const MODELS_PAGE_SIZE = 100;
export const MAX_TOKENS = 1024;
export const REQUEST_TIMEOUT_MS = 90_000;
export const MAX_CHAT_NAME_LENGTH = 80;

/** Overflow smaller than this isn't worth a "View more…" link. */
export const OVERFLOW_TOLERANCE_PX = 8;

/** `udm` value of Google's "Web" tab, which has no AI Overview. */
export const WEB_RESULTS_MODE = '14';

/** First words that mark a query as a question when it has no question mark. */
export const QUESTION_STARTERS: ReadonlySet<string> = new Set([
  'who',
  'what',
  'when',
  'where',
  'why',
  'how',
  'which',
  'whose',
  'whom',
  'is',
  'are',
  'was',
  'were',
  'am',
  'do',
  'does',
  'did',
  'can',
  'could',
  'will',
  "won't",
  'would',
  'shall',
  'should',
  'may',
  'might',
  'must',
  'have',
  'has',
  'had',
]);

export const INSTRUCTIONS =
  'Answer this web search query as a concise answer box above search results. Lead with the direct answer, then brief supporting detail. Use light Markdown (short paragraphs, bullet lists, bold, inline code). No preamble.';

/** GM storage keys, unchanged from the standalone script so its settings carry over. */
export const STORAGE_KEYS = {
  apiKey: 'apiKey',
  model: 'model',
  keepChats: 'keepChats',
  answerAll: 'answerAll',
  autoModel: 'autoModel',
  orgId: 'orgId',
} as const;

export const HTTP_STATUS = {
  unauthorized: 401,
  forbidden: 403,
  notFound: 404,
  tooManyRequests: 429,
} as const;
