import { getPath, getProp, isString } from '@userscripts/lib/guards';
import { log } from '@userscripts/lib/log';
import { readStored, writeStored } from '@userscripts/lib/storage';
import type { Answer } from './answer';
import {
  CLAUDE_URL,
  HTTP_STATUS,
  INSTRUCTIONS,
  MAX_CHAT_NAME_LENGTH,
  STORAGE_KEYS,
} from './config';
import { ClaudeError, gmRequest } from './http';
import type { Settings } from './settings';
import { isTokenUsage, readUsage, type TokenUsage } from './usage';

const SSE_DATA_PREFIX = 'data:';

/**
 * Call claude.ai's web API. The userscript manager sends the user's claude.ai
 * cookies, so the request runs as their signed-in session.
 * @param method - HTTP method.
 * @param path - Path under `/api`.
 * @param data - JSON body.
 * @returns The response body text.
 */
function claudeWeb(
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  data?: unknown,
): Promise<string> {
  return gmRequest(method, `${CLAUDE_URL}/api${path}`, { data });
}

/**
 * Whether a claude.ai organization can be chatted with.
 * @param org - One entry of the organizations list.
 * @returns `true` when its capabilities include `chat`.
 */
function canChat(org: unknown): boolean {
  const capabilities: unknown = getProp(org, 'capabilities');
  return Array.isArray(capabilities) && capabilities.includes('chat');
}

/**
 * The user's claude.ai organization ID, cached after the first lookup.
 * @returns The organization UUID.
 * @throws ClaudeError (401) when the account has no organization, i.e. is signed out.
 */
async function getOrgId(): Promise<string> {
  const cached = await readStored(STORAGE_KEYS.orgId, isString);
  if (cached) return cached;
  const orgs: unknown = JSON.parse(await claudeWeb('GET', '/organizations'));
  const list: unknown[] = Array.isArray(orgs) ? orgs : [];
  const id = getProp(list.find(canChat) ?? list[0], 'uuid');
  if (!isString(id)) throw new ClaudeError(HTTP_STATUS.unauthorized, '');
  await writeStored(STORAGE_KEYS.orgId, id);
  return id;
}

/**
 * Parse one `data:` line of the event stream.
 * @param line - The line, including its `data:` prefix.
 * @returns The event, or `undefined` when the payload isn't JSON.
 */
function parseEvent(line: string): unknown {
  try {
    return JSON.parse(line.slice(SSE_DATA_PREFIX.length));
  } catch {
    // Keep-alives and partial lines carry no JSON.
    return undefined;
  }
}

/**
 * The text one stream event contributes. Older responses use `completion`
 * events, newer ones Messages API text deltas.
 * @param event - A parsed event.
 * @returns The text, or an empty string for other event types.
 * @throws Error when the event is an `error` event.
 */
function getEventText(event: unknown): string {
  const type = getProp(event, 'type');
  if (type === 'error') {
    const message = getPath(event, 'error', 'message');
    throw new Error(isString(message) ? message : 'Claude returned an error');
  }
  const text =
    type === 'completion'
      ? getProp(event, 'completion')
      : type === 'content_block_delta' && getPath(event, 'delta', 'type') === 'text_delta'
        ? getPath(event, 'delta', 'text')
        : undefined;
  return isString(text) ? text : '';
}

/** What claude.ai's event stream said. */
export interface Completion {
  readonly text: string;
  readonly model?: string;
  readonly usage?: TokenUsage;
}

/**
 * Collect the answer from claude.ai's Server-Sent Events response, with the
 * model and token usage when the stream reports them.
 * @param eventStream - The whole response body.
 * @returns The trimmed answer text, plus model and usage if present.
 * @throws Error when the stream carries an `error` event.
 * @example
 * ```typescript
 * parseStream('data: {"type":"completion","completion":"Hi","model":"claude-x"}\n\n');
 * // { text: 'Hi', model: 'claude-x' }
 * ```
 */
export function parseStream(eventStream: string): Completion {
  let text = '';
  let model: string | undefined;
  let usage: Partial<TokenUsage> = {};
  for (const line of eventStream.split('\n')) {
    if (!line.startsWith(SSE_DATA_PREFIX)) continue;
    const event = parseEvent(line);
    text += getEventText(event);
    // `message_start` nests both under `message`; other events carry them directly.
    const eventModel = getProp(event, 'model') ?? getPath(event, 'message', 'model');
    if (isString(eventModel)) model = eventModel;
    usage = readUsage(getPath(event, 'message', 'usage'), usage);
    usage = readUsage(getProp(event, 'usage'), usage);
  }
  return {
    text: text.trim(),
    ...(model !== undefined && { model }),
    ...(isTokenUsage(usage) && { usage }),
  };
}

/**
 * Delete the chat a search created. Failures are logged, never thrown.
 * @param conversationPath - API path of the conversation.
 * @returns Resolves once the request settles.
 */
async function deleteConversation(conversationPath: string): Promise<void> {
  try {
    await claudeWeb('DELETE', conversationPath);
  } catch (error) {
    log.warn(`Failed to delete claude.ai search chat ${conversationPath}`, error);
  }
}

/**
 * Answer a query through the user's claude.ai login, in a new chat that is
 * deleted afterwards unless history is kept.
 * @param query - The search query.
 * @param settings - The current settings.
 * @param isRetry - Set on the second attempt, after a stale cached organization.
 * @returns The answer, with the chat's URL when history is kept.
 * @throws ClaudeError or Error when signed out, rate limited, or the reply is empty.
 * @example
 * ```typescript
 * const { text, chatUrl } = await askClaudeSession('capital of France', settings);
 * ```
 */
export async function askClaudeSession(
  query: string,
  settings: Settings,
  isRetry = false,
): Promise<Answer> {
  const orgId = await getOrgId();
  const conversationId = crypto.randomUUID();
  const conversationPath = `/organizations/${orgId}/chat_conversations/${conversationId}`;
  try {
    await claudeWeb('POST', `/organizations/${orgId}/chat_conversations`, {
      uuid: conversationId,
      name: `Search: ${query}`.slice(0, MAX_CHAT_NAME_LENGTH),
    });
    const eventStream = await claudeWeb('POST', `${conversationPath}/completion`, {
      prompt: `${INSTRUCTIONS}\n\nSearch query: ${query}`,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      attachments: [],
      files: [],
      rendering_mode: 'messages',
    });
    const completion = parseStream(eventStream);
    if (!completion.text) throw new Error('Empty response');
    if (!settings.keepChats) return completion;
    return { ...completion, chatUrl: `${CLAUDE_URL}/chat/${conversationId}` };
  } catch (error) {
    // A cached organization goes stale when the user switches claude.ai accounts.
    const isStaleOrg =
      !isRetry &&
      error instanceof ClaudeError &&
      (error.status === HTTP_STATUS.forbidden || error.status === HTTP_STATUS.notFound);
    if (!isStaleOrg) throw error;
    await writeStored(STORAGE_KEYS.orgId, '');
    return await askClaudeSession(query, settings, true);
  } finally {
    if (!settings.keepChats) void deleteConversation(conversationPath);
  }
}
