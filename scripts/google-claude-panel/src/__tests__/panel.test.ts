import { beforeEach, describe, expect, it } from 'vitest';
import { ClaudeError } from '../http';
import { addShowMore, createPanel, mountPanel, showAnswer, showError } from '../panel';
import type { Settings } from '../settings';

const login: Settings = { apiKey: '', model: '', keepChats: false, answerAll: false };
const api: Settings = { ...login, apiKey: 'test-key' };

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('createPanel', () => {
  it('starts with "Thinking…" and a link that carries the query to Claude', () => {
    const panel = createPanel('a & b');
    expect(panel.body.textContent).toBe('Thinking…');
    expect(panel.continueLink.href).toBe('https://claude.ai/new?q=a%20%26%20b');
  });

  it('shows the installed version, linking to the README', () => {
    const version =
      createPanel('q').root.querySelector<HTMLAnchorElement>('.cl-footer .cl-version')!;
    expect(version.textContent).toBe('v1.2.3');
    expect(version.href).toBe(
      'https://github.com/jhyland87/userscripts/tree/main/scripts/google-claude-panel#readme',
    );
    expect(version.target).toBe('_blank');
  });
});

describe('mountPanel', () => {
  it('goes above the results', async () => {
    document.body.innerHTML = '<div id="center_col"><div id="top"></div><div id="res"></div></div>';
    const panel = createPanel('q');
    expect(await mountPanel(panel)).toBe(true);
    expect(panel.root.nextElementSibling?.id).toBe('res');
  });

  it('goes first in the column when there is no results block', async () => {
    document.body.innerHTML = '<div id="center_col"><div id="top"></div></div>';
    const panel = createPanel('q');
    expect(await mountPanel(panel)).toBe(true);
    expect(document.querySelector('#center_col')?.firstElementChild).toBe(panel.root);
  });

  it('reports a page with no results column', async () => {
    expect(await mountPanel(createPanel('q'))).toBe(false);
  });
});

describe('showAnswer', () => {
  it('renders the Markdown and links to the kept chat', () => {
    const panel = createPanel('q');
    showAnswer(panel, { text: '**Paris**', chatUrl: 'https://claude.ai/chat/abc' });
    expect(panel.body.innerHTML).toBe('<p><strong>Paris</strong></p>');
    expect(panel.continueLink.href).toBe('https://claude.ai/chat/abc');
    expect(panel.continueLink.textContent).toBe('Continue this chat ↗');
  });
});

describe('showAnswer model and usage', () => {
  it.each([
    [
      'model and tokens',
      { model: 'claude-sonnet-9', usage: { inputTokens: 40, outputTokens: 1120 } },
      'claude-sonnet-9 · 1,160 tokens',
      '40 input + 1,120 output tokens',
    ],
    ['model only', { model: 'claude-sonnet-9' }, 'claude-sonnet-9', ''],
    ['neither', {}, '', ''],
  ])('shows %s', (_label, extra, text, title) => {
    const panel = createPanel('q');
    showAnswer(panel, { text: 'Paris', ...extra });
    expect(panel.root.querySelector('.cl-footer .cl-meta')).toBe(panel.meta);
    expect(panel.meta.textContent).toBe(text);
    expect(panel.meta.title).toBe(title);
  });
});

describe('showError', () => {
  it.each([
    ['a rejected API key', api, new ClaudeError(401, ''), 'API key was rejected'],
    ['a signed-out session (401)', login, new ClaudeError(401, ''), 'Sign in to claude.ai'],
    ['a signed-out session (403)', login, new ClaudeError(403, ''), 'Sign in to claude.ai'],
    [
      'a usage limit',
      login,
      new ClaudeError(429, '{"error":{"message":"Try later"}}'),
      'Claude usage limit reached: Try later',
    ],
    ['any other error', api, new Error('Network error'), 'Claude error: Network error'],
  ])('explains %s', (_label, settings, error, expected) => {
    const panel = createPanel('q');
    showError(panel, error, settings);
    expect(panel.body.textContent).toContain(expected);
  });
});

describe('addShowMore', () => {
  const mounted = (scrollHeight: number) => {
    const panel = createPanel('q');
    document.body.append(panel.root);
    Object.defineProperty(panel.body, 'scrollHeight', { value: scrollHeight });
    Object.defineProperty(panel.body, 'clientHeight', { value: 200 });
    addShowMore(panel);
    return panel;
  };

  it('un-clips an answer that fits', () => {
    const panel = mounted(204);
    expect(panel.body.classList.contains('cl-collapsed')).toBe(false);
    expect(panel.root.querySelector('.cl-more')).toBeNull();
  });

  it('expands a long answer when "View more…" is clicked', () => {
    const panel = mounted(900);
    const more = panel.root.querySelector<HTMLAnchorElement>('.cl-more')!;
    expect(panel.body.classList.contains('cl-collapsed')).toBe(true);
    more.click();
    expect(panel.body.classList.contains('cl-collapsed')).toBe(false);
    expect(panel.root.querySelector('.cl-more')).toBeNull();
  });
});
