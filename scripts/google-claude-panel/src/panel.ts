import { el } from '@userscripts/lib/element';
import { GM } from 'vite-plugin-monkey/dist/client';
import type { Answer } from './answer';
import { CLAUDE_URL, HTTP_STATUS, OVERFLOW_TOLERANCE_PX, README_URL } from './config';
import { ClaudeError } from './http';
import { renderMarkdown } from './markdown';
import type { Settings } from './settings';
import { formatUsage } from './usage';

const COLLAPSED_CLASS = 'cl-collapsed';

/** The panel and the parts of it that change. */
export interface Panel {
  readonly root: HTMLDivElement;
  readonly body: HTMLDivElement;
  readonly continueLink: HTMLAnchorElement;
  /** Faint footer text: the model and token usage of the answer shown. */
  readonly meta: HTMLSpanElement;
}

/**
 * A link that opens in a new tab.
 * @param href - Where it goes.
 * @param text - Link text.
 * @returns The anchor.
 */
function externalLink(href: string, text: string): HTMLAnchorElement {
  return el('a', { text, attrs: { href, target: '_blank', rel: 'noopener' } });
}

/**
 * The installed script version, linking to the script's README.
 * @returns The anchor, e.g. `v2.2.0`.
 */
function versionLink(): HTMLAnchorElement {
  const link = externalLink(README_URL, `v${GM.info.script.version}`);
  link.className = 'cl-version';
  link.title = 'Google → Claude answer panel: open the README';
  return link;
}

/**
 * Replace the panel body with a muted status line.
 * @param panel - The panel.
 * @param content - Text and nodes for the line.
 */
function showMessage(panel: Panel, ...content: Array<Node | string>): void {
  panel.body.replaceChildren(el('p', { className: 'cl-muted' }, ...content));
}

/**
 * Build the (still detached) panel, showing "Thinking…".
 * @param query - The search query, used for the "Continue in Claude" link.
 * @returns The panel.
 * @example
 * ```typescript
 * const panel = createPanel('capital of France');
 * document.body.prepend(panel.root);
 * ```
 */
export function createPanel(query: string): Panel {
  const body = el('div', { className: `cl-body ${COLLAPSED_CLASS}` });
  const meta = el('span', { className: 'cl-meta' });
  const continueLink = externalLink(
    `${CLAUDE_URL}/new?q=${encodeURIComponent(query)}`,
    'Continue in Claude ↗',
  );
  const root = el(
    'div',
    { id: 'claude-panel' },
    el(
      'div',
      { className: 'cl-header' },
      el('span', { className: 'cl-logo', text: '✳' }),
      el('span', { text: 'Claude' }),
    ),
    body,
    el(
      'div',
      { className: 'cl-footer' },
      continueLink,
      el('span', { className: 'cl-info' }, meta, versionLink()),
    ),
  );
  const panel: Panel = { root, body, continueLink, meta };
  showMessage(panel, 'Thinking…');
  return panel;
}

/**
 * Resolve once the document has been parsed.
 * @returns Resolves at `DOMContentLoaded`, or at once when it already fired.
 */
function whenDomReady(): Promise<void> {
  return new Promise((resolve) => {
    if (document.readyState !== 'loading') {
      resolve();
      return;
    }
    document.addEventListener('DOMContentLoaded', () => resolve(), { once: true });
  });
}

/**
 * Insert the panel above Google's results once the page has been parsed.
 * @param panel - The panel.
 * @returns `false` when the page has no results column to put it in.
 * @example
 * ```typescript
 * const isMounted = await mountPanel(panel);
 * ```
 */
export async function mountPanel(panel: Panel): Promise<boolean> {
  await whenDomReady();
  const column = document.querySelector('#center_col');
  if (!column) return false;
  const results = column.querySelector('#res');
  if (results) {
    results.before(panel.root);
    return true;
  }
  column.prepend(panel.root);
  return true;
}

/**
 * Show Claude's answer with its model and token usage, and point the footer
 * link at its chat when there is one.
 * @param panel - The panel.
 * @param answer - The answer to render.
 * @example
 * ```typescript
 * showAnswer(panel, { text: '**Paris**' });
 * ```
 */
export function showAnswer(panel: Panel, answer: Answer): void {
  panel.body.replaceChildren(renderMarkdown(answer.text));
  panel.meta.textContent = formatUsage(answer.model, answer.usage);
  if (answer.usage) {
    const { inputTokens, outputTokens } = answer.usage;
    panel.meta.title = `${inputTokens.toLocaleString('en-US')} input + ${outputTokens.toLocaleString('en-US')} output tokens`;
  }
  if (!answer.chatUrl) return;
  panel.continueLink.href = answer.chatUrl;
  panel.continueLink.textContent = 'Continue this chat ↗';
}

/**
 * Explain a failed request in the panel, with what to do about it.
 * @param panel - The panel.
 * @param error - Whatever the request threw.
 * @param settings - The current settings, which decide the sign-in advice.
 * @example
 * ```typescript
 * showError(panel, new ClaudeError(429, ''), settings); // 'Claude usage limit reached: HTTP 429'
 * ```
 */
export function showError(panel: Panel, error: unknown, settings: Settings): void {
  const status = error instanceof ClaudeError ? error.status : undefined;
  const message = error instanceof Error ? error.message : String(error);
  const isRejected = status === HTTP_STATUS.unauthorized || status === HTTP_STATUS.forbidden;

  if (settings.apiKey && status === HTTP_STATUS.unauthorized) {
    showMessage(
      panel,
      "Your Anthropic API key was rejected. Update or clear it from the userscript manager's menu.",
    );
    return;
  }
  if (!settings.apiKey && isRejected) {
    showMessage(
      panel,
      externalLink(`${CLAUDE_URL}/login`, 'Sign in to claude.ai'),
      " or set an Anthropic API key from the userscript manager's menu to see answers here.",
    );
    return;
  }
  if (status === HTTP_STATUS.tooManyRequests) {
    showMessage(panel, `Claude usage limit reached: ${message}`);
    return;
  }
  showMessage(panel, `Claude error: ${message}`);
}

/**
 * Leave a long answer clipped behind a "View more…" link, and un-clip a short
 * one. Needs the panel in the page, since it measures the rendered height.
 * @param panel - The mounted panel, already showing its answer.
 * @example
 * ```typescript
 * if (await mountPanel(panel)) addShowMore(panel);
 * ```
 */
export function addShowMore(panel: Panel): void {
  const { body } = panel;
  if (body.scrollHeight <= body.clientHeight + OVERFLOW_TOLERANCE_PX) {
    body.classList.remove(COLLAPSED_CLASS);
    return;
  }
  const viewMoreLink = el('a', {
    className: 'cl-more',
    text: 'View more…',
    attrs: { href: '#', role: 'button' },
    on: {
      click: (event) => {
        event.preventDefault();
        body.classList.remove(COLLAPSED_CLASS);
        viewMoreLink.remove();
      },
    },
  });
  body.after(viewMoreLink);
}
