import { getProp, isRecord, isString } from '@userscripts/lib/guards';
import { askClaudeApi } from './anthropic-api';
import { askClaudeSession } from './claude-session';
import type { Settings } from './settings';
import { isTokenUsage, type TokenUsage } from './usage';

/** Claude's answer to one search. */
export interface Answer {
  /** The answer, as Markdown. */
  readonly text: string;
  /** The claude.ai chat holding this answer, when it was kept in history. */
  readonly chatUrl?: string;
  /** The model that answered, when the response names it. */
  readonly model?: string;
  /** Tokens the answer cost, when the response reports them. */
  readonly usage?: TokenUsage;
}

/**
 * Type guard for an {@link Answer} read back from `sessionStorage`.
 * @param value - The parsed cache entry.
 * @returns `true` when it has answer text and its optional parts are well-formed.
 */
function isAnswer(value: unknown): value is Answer {
  if (!isRecord(value) || !isString(value.text)) return false;
  const chatUrl = getProp(value, 'chatUrl');
  const model = getProp(value, 'model');
  const usage = getProp(value, 'usage');
  return (
    (chatUrl == null || isString(chatUrl)) &&
    (model == null || isString(model)) &&
    (usage == null || isTokenUsage(usage))
  );
}

/**
 * Read a cached answer.
 * @param cacheKey - The `sessionStorage` key.
 * @returns The answer, or `undefined` when missing or unreadable.
 */
function readCached(cacheKey: string): Answer | undefined {
  const raw = sessionStorage.getItem(cacheKey);
  if (!raw) return undefined;
  try {
    const cached: unknown = JSON.parse(raw);
    return isAnswer(cached) ? cached : undefined;
  } catch {
    // A corrupt entry is just a cache miss.
    return undefined;
  }
}

/**
 * Answer a search query with Claude, through the API when a key is set and the
 * claude.ai login otherwise. Answers are cached for the tab's session, so
 * back/forward navigation doesn't spend usage on the same query again.
 * @param query - The search query.
 * @param settings - The current settings.
 * @returns The answer.
 * @throws ClaudeError or Error when the request fails or comes back empty.
 * @example
 * ```typescript
 * const { text } = await getAnswer('capital of France', settings); // 'Paris…'
 * ```
 */
export async function getAnswer(query: string, settings: Settings): Promise<Answer> {
  const source = settings.apiKey ? `api:${settings.model || 'auto'}` : 'session';
  const cacheKey = `claude-answer:${source}:${query}`;
  const cached = readCached(cacheKey);
  if (cached) return cached;
  const answer = settings.apiKey
    ? await askClaudeApi(query, settings)
    : await askClaudeSession(query, settings);
  sessionStorage.setItem(cacheKey, JSON.stringify(answer));
  return answer;
}
