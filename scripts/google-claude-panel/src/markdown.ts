import { el } from '@userscripts/lib/element';

// Inline code, bold, or an http(s) link.
const INLINE_PATTERN = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
const HEADING_PATTERN = /^#{1,6}\s+(.*)/;
const LIST_ITEM_PATTERN = /^\s*(?:[-*]|(\d+)\.)\s+(.*)/;
const CODE_FENCE = '```';

/**
 * Render inline Markdown (code, bold, links) as DOM nodes. Nodes are built
 * one by one because Google's Trusted Types policy can block `innerHTML`.
 * @param text - One line or paragraph of Markdown.
 * @returns Text and element nodes, in order.
 * @example
 * ```typescript
 * renderInline('Use **bold** or `code`'); // ['Use ', <strong>, ' or ', <code>]
 * ```
 */
export function renderInline(text: string): Array<Node | string> {
  const nodes: Array<Node | string> = [];
  let last = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    const [token, code, bold, linkText, linkUrl] = match;
    if (match.index > last) nodes.push(text.slice(last, match.index));
    last = match.index + token.length;
    if (code) {
      nodes.push(el('code', { text: code }));
      continue;
    }
    if (bold) {
      nodes.push(el('strong', { text: bold }));
      continue;
    }
    nodes.push(
      el('a', {
        text: linkText ?? '',
        attrs: { href: linkUrl ?? '', target: '_blank', rel: 'noopener' },
      }),
    );
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

/**
 * Render the light Markdown Claude answers with: paragraphs, headings (all as
 * `<h3>`), bullet and numbered lists, fenced code blocks and inline styles.
 * @param markdown - The answer text.
 * @returns A fragment ready to insert.
 * @example
 * ```typescript
 * renderMarkdown('# Title\n\n- one\n- two'); // <h3>Title</h3><ul><li>one</li><li>two</li></ul>
 * ```
 */
export function renderMarkdown(markdown: string): DocumentFragment {
  const fragment = document.createDocumentFragment();
  let list: HTMLOListElement | HTMLUListElement | undefined;
  let codeLines: string[] | undefined;
  let paragraph: string[] = [];

  const flushParagraph = (): void => {
    if (!paragraph.length) return;
    fragment.append(el('p', {}, ...renderInline(paragraph.join(' '))));
    paragraph = [];
  };

  const flushCode = (): void => {
    if (!codeLines) return;
    fragment.append(el('pre', {}, el('code', { text: codeLines.join('\n') })));
    codeLines = undefined;
  };

  for (const line of markdown.split('\n')) {
    if (line.startsWith(CODE_FENCE)) {
      if (codeLines) {
        flushCode();
        continue;
      }
      flushParagraph();
      list = undefined;
      codeLines = [];
      continue;
    }
    if (codeLines) {
      codeLines.push(line);
      continue;
    }

    const heading = HEADING_PATTERN.exec(line);
    if (heading) {
      flushParagraph();
      list = undefined;
      fragment.append(el('h3', {}, ...renderInline(heading[1] ?? '')));
      continue;
    }

    const item = LIST_ITEM_PATTERN.exec(line);
    if (item) {
      flushParagraph();
      const tag = item[1] ? 'ol' : 'ul';
      if (list?.localName !== tag) {
        list = el(tag);
        fragment.append(list);
      }
      list.append(el('li', {}, ...renderInline(item[2] ?? '')));
      continue;
    }

    list = undefined;
    if (!line.trim()) {
      flushParagraph();
      continue;
    }
    paragraph.push(line.trim());
  }
  flushParagraph();
  // An unterminated fence still shows its code.
  flushCode();
  return fragment;
}
