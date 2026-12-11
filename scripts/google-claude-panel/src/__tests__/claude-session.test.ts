import { gmStore, resetGm } from '@userscripts/lib/testing/gm-stub';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { askClaudeSession, parseStream } from '../claude-session';
import { ClaudeError, gmRequest } from '../http';
import type * as Http from '../http';
import type { Settings } from '../settings';

vi.mock('../http', async (importOriginal) => ({
  ...(await importOriginal<typeof Http>()),
  gmRequest: vi.fn(),
}));

const request = vi.mocked(gmRequest);
const settings: Settings = { apiKey: '', model: '', keepChats: false, answerAll: false };
const ORGS = JSON.stringify([
  { uuid: 'org-api', capabilities: ['api'] },
  { uuid: 'org-chat', capabilities: ['chat'] },
]);
const STREAM = 'data: {"type":"completion","completion":"Paris"}\n\n';
const calls = (): string[] => request.mock.calls.map(([method, url]) => `${method} ${url}`);

beforeEach(() => {
  resetGm();
  request.mockReset();
  vi.spyOn(crypto, 'randomUUID').mockReturnValue('00000000-0000-4000-8000-000000000000');
});

describe('parseStream', () => {
  it.each([
    [
      'legacy completion events',
      'data: {"type":"completion","completion":"Hel"}\ndata: {"type":"completion","completion":"lo"}',
      'Hello',
    ],
    [
      'Messages API text deltas',
      'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":" Hi "}}',
      'Hi',
    ],
    [
      'other events and non-JSON lines',
      'data: [DONE]\ndata: {"type":"ping"}\ndata: {"type":"content_block_delta","delta":{"type":"input_json_delta","partial_json":"x"}}',
      '',
    ],
  ])('reads %s', (_label, stream, expected) => {
    expect(parseStream(stream).text).toBe(expected);
  });

  it('throws the message of an error event', () => {
    expect(() => parseStream('data: {"type":"error","error":{"message":"Overloaded"}}')).toThrow(
      'Overloaded',
    );
  });
});

describe('parseStream model and usage', () => {
  it('reads them from a Messages API stream', () => {
    const stream = [
      'data: {"type":"message_start","message":{"model":"claude-sonnet-9","usage":{"input_tokens":40,"output_tokens":1}}}',
      'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Paris"}}',
      'data: {"type":"message_delta","delta":{},"usage":{"output_tokens":120}}',
    ].join('\n');
    expect(parseStream(stream)).toEqual({
      text: 'Paris',
      model: 'claude-sonnet-9',
      usage: { inputTokens: 40, outputTokens: 120 },
    });
  });

  it('reads the model from legacy completion events, with no usage', () => {
    expect(parseStream('data: {"type":"completion","completion":"Hi","model":"claude-x"}')).toEqual(
      { text: 'Hi', model: 'claude-x' },
    );
  });

  it('leaves usage out when only one count is reported', () => {
    expect(
      parseStream(
        'data: {"type":"completion","completion":"Hi"}\ndata: {"type":"message_delta","usage":{"output_tokens":5}}',
      ),
    ).toEqual({ text: 'Hi' });
  });
});

describe('askClaudeSession', () => {
  const chat =
    'https://claude.ai/api/organizations/org-chat/chat_conversations/00000000-0000-4000-8000-000000000000';

  it('asks in a new chat of the chat-capable org, then deletes it', async () => {
    request
      .mockResolvedValueOnce(ORGS)
      .mockResolvedValueOnce('{}')
      .mockResolvedValueOnce(STREAM)
      .mockResolvedValueOnce('');
    expect(await askClaudeSession('capital of France', settings)).toEqual({ text: 'Paris' });
    expect(calls()).toEqual([
      'GET https://claude.ai/api/organizations',
      'POST https://claude.ai/api/organizations/org-chat/chat_conversations',
      `POST ${chat}/completion`,
      `DELETE ${chat}`,
    ]);
    expect(gmStore.get('orgId')).toBe('org-chat');
  });

  it('keeps the chat and links to it when history is on', async () => {
    gmStore.set('orgId', 'org-chat');
    request.mockResolvedValueOnce('{}').mockResolvedValueOnce(STREAM);
    expect(await askClaudeSession('q', { ...settings, keepChats: true, answerAll: false })).toEqual(
      {
        text: 'Paris',
        chatUrl: 'https://claude.ai/chat/00000000-0000-4000-8000-000000000000',
      },
    );
    expect(calls().some((call) => call.startsWith('DELETE'))).toBe(false);
  });

  it('looks the org up again when the cached one is stale', async () => {
    gmStore.set('orgId', 'org-old');
    request.mockImplementation(async (method, url) => {
      if (url.includes('org-old')) throw new ClaudeError(403, '');
      if (url.endsWith('/organizations')) return ORGS;
      return method === 'POST' && url.endsWith('/completion') ? STREAM : '';
    });
    expect(await askClaudeSession('q', settings)).toEqual({ text: 'Paris' });
    expect(gmStore.get('orgId')).toBe('org-chat');
  });

  it('reports a signed-out account as 401', async () => {
    request.mockResolvedValueOnce('[]');
    await expect(askClaudeSession('q', settings)).rejects.toMatchObject({ status: 401 });
  });
});
