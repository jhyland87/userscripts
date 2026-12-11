import { removeElements } from '@userscripts/lib/dom';
import { win } from '@userscripts/lib/env';
import { exposeGlobal } from '@userscripts/lib/expose';
import { getPath, isRecord, isString } from '@userscripts/lib/guards';
import { log as rootLog } from '@userscripts/lib/log';
import type { Site } from '../types';

const log = rootLog.withPrefix('wired');

/** Tags kept from Wired's serialized body; any other tag is flattened to its children. */
const INLINE_TAGS = new Set(['a', 'em', 'span', 'strong']);

/** Strip the `paywall` marker class from a class string. */
const stripPaywall = (cls: unknown): string | undefined =>
  isString(cls) ? cls.replace(/\s?paywall\s?/, '') : undefined;

/** Split a serialized `[tag, attrs?, ...children]` node into attributes and children. */
const splitNode = (node: readonly unknown[]): [Record<string, unknown>, unknown[]] => {
  const second = node[1];
  return isRecord(second) ? [second, node.slice(2)] : [{}, node.slice(1)];
};

const appendAll = (parent: Node, children: readonly unknown[]): void => {
  for (const child of children) {
    parent.appendChild(buildNode(child));
  }
};

const buildAnchor = (attrs: Record<string, unknown>, children: readonly unknown[]): Node => {
  const a = document.createElement('a');
  const href = isString(attrs.href) ? attrs.href : '';
  const baseCls = stripPaywall(attrs.class) ?? '';
  const rel = isString(attrs.rel) ? attrs.rel : undefined;
  const extra = isRecord(attrs.attributes) ? attrs.attributes : undefined;

  if (attrs.isExternal) {
    const offerUrl = extra?.['data-offer-url'];
    const offer = isString(offerUrl) && offerUrl ? offerUrl : href;
    if (offer) a.setAttribute('data-offer-url', offer);
    const cls = `external-link ${baseCls}`.trim();
    if (cls) a.setAttribute('class', cls);
    a.setAttribute(
      'data-event-click',
      JSON.stringify({ element: 'ExternalLink', outgoingURL: href }),
    );
    if (href) a.setAttribute('href', href);
    if (rel) a.setAttribute('rel', rel);
    a.setAttribute('target', '_blank');
  } else {
    if (href) a.setAttribute('href', href);
    if (baseCls) a.setAttribute('class', baseCls);
    if (rel) a.setAttribute('rel', rel);
  }

  for (const [key, value] of Object.entries(extra ?? {})) {
    if (key === 'data-offer-url') continue;
    a.setAttribute(key, String(value));
  }

  appendAll(a, children);
  return a;
};

const buildGeneric = (
  tag: string,
  attrs: Record<string, unknown>,
  children: readonly unknown[],
): Node => {
  const node = document.createElement(tag);
  const cls = stripPaywall(attrs.class);
  if (cls) node.setAttribute('class', cls);
  appendAll(node, children);
  return node;
};

/**
 * Build a DOM node from Wired's serialized body format
 * (`'text'` or `[tag, attrs?, ...children]`). Only `a`, `em`, `span` and
 * `strong` are kept as elements; other tags are flattened to their children.
 *
 * @param node - A serialized node.
 * @returns A text node, element, or fragment.
 * @example
 * ```typescript
 * buildNode(['em', 'hi']).textContent; // 'hi'
 * buildNode('plain').nodeType; // Node.TEXT_NODE
 * ```
 * @category Sites
 * @group Wired
 * @source src/sites/wired.ts
 */
export function buildNode(node: unknown): Node {
  if (isString(node)) return document.createTextNode(node);
  if (!Array.isArray(node) || node.length === 0) return document.createTextNode('');

  const tag: unknown = node[0];
  const [attrs, children] = splitNode(node);

  if (!isString(tag) || !INLINE_TAGS.has(tag)) {
    const frag = document.createDocumentFragment();
    appendAll(frag, children);
    return frag;
  }
  return tag === 'a' ? buildAnchor(attrs, children) : buildGeneric(tag, attrs, children);
}

/**
 * Build a `<p>` from a serialized paragraph node.
 *
 * @param pNode - A `['p', attrs?, ...children]` node.
 * @returns The paragraph element, without Wired's `paywall` class.
 * @example
 * ```typescript
 * buildParagraph(['p', { class: 'a paywall' }, 'Hello ', ['strong', 'world']]).outerHTML;
 * // '<p class="a">Hello <strong>world</strong></p>'
 * ```
 * @category Sites
 * @group Wired
 * @source src/sites/wired.ts
 */
export function buildParagraph(pNode: readonly unknown[]): HTMLParagraphElement {
  const [attrs, children] = splitNode(pNode);
  const p = document.createElement('p');
  const cls = stripPaywall(attrs.class);
  if (cls) p.setAttribute('class', cls);
  appendAll(p, children);
  return p;
}

/**
 * Pick the top-level paragraph nodes out of the serialized article body.
 *
 * @param body - `__PRELOADED_STATE__.transformed.article.body`.
 * @returns Only the `['p', ...]` nodes.
 * @example
 * ```typescript
 * collectParagraphNodes([['p', 'a'], ['figure'], ['p', 'b']]).length; // 2
 * ```
 * @category Sites
 * @group Wired
 * @source src/sites/wired.ts
 */
export function collectParagraphNodes(body: readonly unknown[]): unknown[][] {
  const paras = body.filter((e): e is unknown[] => Array.isArray(e) && e[0] === 'p');
  log.debug('collected', paras.length, 'paragraph(s)');
  return paras;
}

const getBodyNodes = (): unknown[] | undefined => {
  const state = Reflect.get(win, '__PRELOADED_STATE__');
  if (!state) {
    log.warn('__PRELOADED_STATE__ not present on the page window yet');
    return undefined;
  }
  const body = getPath(state, 'transformed', 'article', 'body');
  return Array.isArray(body) ? body : undefined;
};

const replace = (target: ChildNode): boolean => {
  const body = getBodyNodes();
  if (!body) return false;

  const paraNodes = collectParagraphNodes(body);
  if (paraNodes.length === 0) {
    log.warn('no paragraphs to inject');
    return false;
  }

  if (!target.parentNode) return false;
  target.replaceWith(...paraNodes.map(buildParagraph));
  return true;
};

const defaultTarget = (): Element | null => {
  const junk =
    '.body__container > .journey-unit__container, div:has(>.comment-message-banner-icon), .journey-unit__container';
  removeElements(junk);
  setTimeout(() => removeElements(junk), 500);
  return document.querySelector('.body__inner-container');
};

/** Manual console API, exposed as `__wiredRecon` for debugging. */
const api = {
  run(): boolean {
    const target = defaultTarget();
    return target ? replace(target) : false;
  },
  replace(elem: unknown): boolean {
    return elem instanceof Element ? replace(elem) : false;
  },
  build(): HTMLParagraphElement[] | undefined {
    const body = getBodyNodes();
    return body && collectParagraphNodes(body).map(buildParagraph);
  },
  inspect() {
    const newParagraphs = api.build();
    if (!newParagraphs) return undefined;
    const info = newParagraphs.map((p, index) => {
      const text = (p.textContent ?? '').replace(/\s+/g, ' ').trim();
      return {
        index,
        chars: text.length,
        preview: text.length > 60 ? `${text.slice(0, 60)}…` : text,
      };
    });
    log.table(info);
    return { newParagraphs, info };
  },
  debug(on?: boolean): void {
    exposeGlobal('__WIRED_RECON_DEBUG', on !== false);
    log('debug set to', Reflect.get(win, '__WIRED_RECON_DEBUG'), '(reload to apply fully)');
  },
  version: '4.0.0',
};

export const site: Site = {
  name: 'wired',
  matches: ['https://www.wired.com/*'],
  run() {
    // `window` is the sandbox proxy when a manager sandboxes us; expose on both.
    exposeGlobal('__wiredRecon', api);
    Reflect.set(window, '__wiredRecon', api);
    log.debug('manual API ready: __wiredRecon.run() | .replace(el) | .build() | .inspect()');
    setTimeout(() => api.run(), 2000);
  },
};
