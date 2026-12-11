import { gmStore, resetGm } from '@userscripts/lib/testing/gm-stub';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { askClaudeApi, resolveModel } from '../anthropic-api';
import { ClaudeError, gmRequest } from '../http';
import type * as Http from '../http';
import type { Settings } from '../settings';

vi.mock('../http', async (importOriginal) => ({
  ...(await importOriginal<typeof Http>()),
  gmRequest: vi.fn(),
}));

const request = vi.mocked(gmRequest);
const settings: Settings = {
  apiKey: 'test-key',
  model: '',
  keepChats: false,
  answerAll: false,
};
const MODELS = JSON.stringify({
  data: [{ id: 'claude-opus-9' }, { id: 'claude-sonnet-9' }, { id: 'claude-sonnet-8' }],
});
const reply = (text: string): string => JSON.stringify({ content: [{ type: 'text', text }] });

beforeEach(() => {
  resetGm();
  request.mockReset();
});

describe('resolveModel', () => {
  it('uses the chosen model without a request', async () => {
    expect(await resolveModel({ ...settings, model: 'my-model' })).toBe('my-model');
    expect(request).not.toHaveBeenCalled();
  });

  it('picks the newest Sonnet and caches it', async () => {
    request.mockResolvedValueOnce(MODELS);
    expect(await resolveModel(settings)).toBe('claude-sonnet-9');
    expect(await resolveModel(settings)).toBe('claude-sonnet-9');
    expect(request).toHaveBeenCalledTimes(1);
    expect(gmStore.get('autoModel')).toBe('claude-sonnet-9');
  });

  it('falls back to the first model when there is no Sonnet', async () => {
    request.mockResolvedValueOnce(JSON.stringify({ data: [{ id: 'claude-opus-9' }] }));
    expect(await resolveModel(settings)).toBe('claude-opus-9');
  });

  it('throws when the key has no models', async () => {
    request.mockResolvedValueOnce(JSON.stringify({ data: [] }));
    await expect(resolveModel(settings)).rejects.toThrow('No models available');
  });
});

describe('askClaudeApi', () => {
  it('sends the query with the key and returns the text', async () => {
    gmStore.set('autoModel', 'claude-sonnet-9');
    request.mockResolvedValueOnce(reply(' Paris '));
    expect(await askClaudeApi('capital of France', settings)).toEqual({
      text: 'Paris',
      model: 'claude-sonnet-9',
    });
    const [method, url, options] = request.mock.calls[0]!;
    expect([method, url]).toEqual(['POST', 'https://api.anthropic.com/v1/messages']);
    expect(options?.headers).toMatchObject({ 'x-api-key': 'test-key' });
    expect(options?.data).toMatchObject({
      model: 'claude-sonnet-9',
      messages: [{ role: 'user', content: 'capital of France' }],
    });
  });

  it('looks the model up again when the cached one was retired', async () => {
    gmStore.set('autoModel', 'claude-sonnet-8');
    request
      .mockRejectedValueOnce(new ClaudeError(404, ''))
      .mockResolvedValueOnce(MODELS)
      .mockResolvedValueOnce(reply('Paris'));
    expect(await askClaudeApi('q', settings)).toMatchObject({ text: 'Paris' });
    expect(gmStore.get('autoModel')).toBe('claude-sonnet-9');
  });

  it('does not retry a 404 for a model the user chose', async () => {
    request.mockRejectedValueOnce(new ClaudeError(404, ''));
    await expect(askClaudeApi('q', { ...settings, model: 'gone' })).rejects.toThrow('HTTP 404');
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('reports the model and token usage the API returned', async () => {
    request.mockResolvedValueOnce(
      JSON.stringify({
        model: 'claude-sonnet-9-20260101',
        content: [{ type: 'text', text: 'Paris' }],
        usage: { input_tokens: 40, output_tokens: 120 },
      }),
    );
    expect(await askClaudeApi('q', { ...settings, model: 'claude-sonnet-9' })).toEqual({
      text: 'Paris',
      model: 'claude-sonnet-9-20260101',
      usage: { inputTokens: 40, outputTokens: 120 },
    });
  });

  it('rejects an empty reply', async () => {
    request.mockResolvedValueOnce(JSON.stringify({ content: [] }));
    await expect(askClaudeApi('q', { ...settings, model: 'm' })).rejects.toThrow('Empty response');
  });
});
