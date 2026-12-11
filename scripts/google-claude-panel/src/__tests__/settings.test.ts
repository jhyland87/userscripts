import { gmMenu, gmStore, resetGm } from '@userscripts/lib/testing/gm-stub';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadSettings, registerMenu } from '../settings';

const captions = (): string[] => Array.from(gmMenu.values(), (command) => command.caption);

beforeEach(() => resetGm());

describe('loadSettings', () => {
  it('defaults to the claude.ai login with no history', async () => {
    expect(await loadSettings()).toEqual({
      apiKey: '',
      model: '',
      keepChats: false,
      answerAll: false,
    });
  });

  it('reads the keys the standalone script used', async () => {
    gmStore.set('apiKey', 'test-key');
    gmStore.set('model', 'my-model');
    gmStore.set('keepChats', true);
    gmStore.set('answerAll', true);
    expect(await loadSettings()).toEqual({
      apiKey: 'test-key',
      model: 'my-model',
      keepChats: true,
      answerAll: true,
    });
  });
});

describe('registerMenu', () => {
  it('offers the history toggle in login mode', async () => {
    await registerMenu({ apiKey: '', model: '', keepChats: true, answerAll: false });
    expect(captions()).toEqual([
      'Answer every search, not just questions: OFF',
      'Anthropic API key: not set (using claude.ai login)',
      'Keep searches in claude.ai history: ON',
    ]);
  });

  it('offers the model choice in API mode', async () => {
    await registerMenu({ apiKey: 'test-key', model: '', keepChats: false, answerAll: false });
    expect(captions()).toEqual([
      'Answer every search, not just questions: OFF',
      'Anthropic API key: set',
      'API model: latest Sonnet (auto)',
    ]);
  });
});
