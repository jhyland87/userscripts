import { getProp, isString } from '@userscripts/lib/guards';
import { readStored, writeStored } from '@userscripts/lib/storage';
import type { Answer } from './answer';
import {
  ANTHROPIC_API_URL,
  ANTHROPIC_VERSION,
  HTTP_STATUS,
  INSTRUCTIONS,
  MAX_TOKENS,
  MODELS_PAGE_SIZE,
  PREFERRED_MODEL_FAMILY,
  STORAGE_KEYS,
} from './config';
import { ClaudeError, gmRequest } from './http';
import type { Settings } from './settings';
import { isTokenUsage, readUsage } from './usage';

/**
 * Call the Anthropic API with the user's key.
 * @param apiKey - The Anthropic API key.
 * @param method - HTTP method.
 * @param path - Path under `/v1`.
 * @param data - JSON body.
 * @returns The parsed JSON response.
 */
async function anthropicApi(
  apiKey: string,
  method: 'GET' | 'POST',
  path: string,
  data?: unknown,
): Promise<unknown> {
  const body = await gmRequest(method, `${ANTHROPIC_API_URL}${path}`, {
    headers: { 'x-api-key': apiKey, 'anthropic-version': ANTHROPIC_VERSION },
    data,
  });
  return JSON.parse(body);
}

/**
 * The model to ask: the user's choice, else the newest Sonnet (cached once found).
 * The models endpoint lists newest first, so new releases are picked up without hardcoded IDs.
 * @param settings - The current settings.
 * @returns A model ID.
 * @throws Error when the key has no models at all.
 * @example
 * ```typescript
 * await resolveModel({ ...settings, model: '' }); // 'claude-sonnet-…'
 * ```
 */
export async function resolveModel(settings: Settings): Promise<string> {
  if (settings.model) return settings.model;
  const cached = await readStored(STORAGE_KEYS.autoModel, isString);
  if (cached) return cached;
  const response = await anthropicApi(settings.apiKey, 'GET', `/models?limit=${MODELS_PAGE_SIZE}`);
  const models: unknown = getProp(response, 'data');
  const ids = Array.isArray(models)
    ? models.map((model: unknown) => getProp(model, 'id')).filter(isString)
    : [];
  const id = ids.find((candidate) => candidate.includes(PREFERRED_MODEL_FAMILY)) ?? ids[0];
  if (!id) throw new Error('No models available for this API key');
  await writeStored(STORAGE_KEYS.autoModel, id);
  return id;
}

/**
 * Join the text blocks of a Messages API response.
 * @param message - The parsed response.
 * @returns The trimmed text; empty when there are no text blocks.
 */
function getMessageText(message: unknown): string {
  const content: unknown = getProp(message, 'content');
  if (!Array.isArray(content)) return '';
  return content
    .filter((block: unknown) => getProp(block, 'type') === 'text')
    .map((block: unknown) => getProp(block, 'text'))
    .filter(isString)
    .join('\n')
    .trim();
}

/**
 * Answer a query through the Anthropic API.
 * @param query - The search query.
 * @param settings - The current settings; `apiKey` must be set.
 * @param isRetry - Set on the second attempt, after a retired cached model.
 * @returns The answer with its model and token usage (never with a chat URL).
 * @throws ClaudeError or Error when the request fails or the reply is empty.
 * @example
 * ```typescript
 * const { text } = await askClaudeApi('capital of France', settings);
 * ```
 */
export async function askClaudeApi(
  query: string,
  settings: Settings,
  isRetry = false,
): Promise<Answer> {
  try {
    const requestedModel = await resolveModel(settings);
    const message = await anthropicApi(settings.apiKey, 'POST', '/messages', {
      model: requestedModel,
      max_tokens: MAX_TOKENS,
      system: INSTRUCTIONS,
      messages: [{ role: 'user', content: query }],
    });
    const text = getMessageText(message);
    if (!text) throw new Error('Empty response');
    const model: unknown = getProp(message, 'model');
    const usage = readUsage(getProp(message, 'usage'));
    return {
      text,
      model: isString(model) ? model : requestedModel,
      ...(isTokenUsage(usage) && { usage }),
    };
  } catch (error) {
    // A cached automatic model returns 404 once it is retired.
    const isRetiredModel =
      !isRetry &&
      !settings.model &&
      error instanceof ClaudeError &&
      error.status === HTTP_STATUS.notFound;
    if (!isRetiredModel) throw error;
    await writeStored(STORAGE_KEYS.autoModel, '');
    return askClaudeApi(query, settings, true);
  }
}
