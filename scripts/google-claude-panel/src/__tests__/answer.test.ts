import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAnswer } from '../answer';
import { askClaudeApi } from '../anthropic-api';
import { askClaudeSession } from '../claude-session';
import type { Settings } from '../settings';

vi.mock('../anthropic-api', () => ({ askClaudeApi: vi.fn() }));
vi.mock('../claude-session', () => ({ askClaudeSession: vi.fn() }));

const login: Settings = { apiKey: '', model: '', keepChats: false, answerAll: false };
const api: Settings = { ...login, apiKey: 'test-key' };

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(askClaudeApi).mockReset().mockResolvedValue({ text: 'from api' });
  vi.mocked(askClaudeSession).mockReset().mockResolvedValue({ text: 'from login' });
});

describe('getAnswer', () => {
  it('uses the claude.ai login without an API key, and the API with one', async () => {
    expect(await getAnswer('q', login)).toEqual({ text: 'from login' });
    expect(await getAnswer('q', api)).toEqual({ text: 'from api' });
  });

  it('answers a repeated query from the session cache', async () => {
    await getAnswer('q', login);
    expect(await getAnswer('q', login)).toEqual({ text: 'from login' });
    expect(askClaudeSession).toHaveBeenCalledTimes(1);
  });

  it('ignores an unreadable cache entry', async () => {
    sessionStorage.setItem('claude-answer:session:q', '{"text":');
    expect(await getAnswer('q', login)).toEqual({ text: 'from login' });
  });

  it('does not cache a failure', async () => {
    vi.mocked(askClaudeSession).mockRejectedValueOnce(new Error('Network error'));
    await expect(getAnswer('q', login)).rejects.toThrow('Network error');
    expect(await getAnswer('q', login)).toEqual({ text: 'from login' });
  });
});
