import { onLoad, removeElements, waitForQuiet } from '@userscripts/lib/dom';
import { getPath, isRecord, isString } from '@userscripts/lib/guards';
import { log as rootLog } from '@userscripts/lib/log';
import { mostCommon } from '@userscripts/lib/tally';
import type { Site } from '../types';

const log = rootLog.withPrefix('theatlantic');

/** Class strings applied to injected nodes. The Atlantic's hashes change per build. */
export interface AtlanticClasses {
  paragraph: string;
  legacyHtml: string;
  relatedLink: string;
}

/** A block of the article body from the page's `urqlState`. */
export interface AtlanticBlock {
  __typename?: string;
  innerHtml?: string;
  tagName?: string;
  idAttr?: string;
  className?: string;
  style?: string;
  index?: number;
}

/** The article payload: `{ content: [...blocks] }`. */
export interface AtlanticArticle {
  content: AtlanticBlock[];
}

/** Class-name prefixes to sample from the live DOM, per kind of node. */
const CLASS_PATTERNS: Record<
  'paragraph' | 'legacyHtml' | 'legacyHtmlVariant' | 'relatedLink',
  { tag: string; prefix: string }
> = {
  paragraph: { tag: 'p', prefix: 'ArticleParagraph_root_' },
  legacyHtml: { tag: 'div', prefix: 'ArticleLegacyHtml_root_' },
  legacyHtmlVariant: { tag: 'div', prefix: 'ArticleLegacyHtml_' },
  relatedLink: { tag: 'p', prefix: 'ArticleRelatedContentLink_root_' },
};

const FALLBACK_CLS: Readonly<AtlanticClasses> = {
  paragraph: 'ArticleParagraph_root__4mszW',
  legacyHtml: 'ArticleLegacyHtml_root__WFd2I ArticleLegacyHtml_standard__kC_zi',
  relatedLink: 'ArticleRelatedContentLink_root__VYc9V',
};

const VOID_TAGS = new Set(['hr', 'br', 'img', 'input', 'meta', 'link']);
const REPLACEMENT_ID = '__atlantic-unpaywall-body';

/** Every class token on `tag` elements in `scope` that starts with `prefix`. */
const classTokens = (scope: ParentNode, tag: string, prefix: string): string[] => {
  const tokens: string[] = [];
  for (const node of scope.querySelectorAll(`${tag}[class]`)) {
    for (const cls of node.classList) {
      if (cls.startsWith(prefix)) tokens.push(cls);
    }
  }
  return tokens;
};

const discoverClasses = (): AtlanticClasses => {
  const scope = document.querySelector('.article-content-body');
  if (!scope) {
    log.warn('.article-content-body not found — using fallback classes');
    return { ...FALLBACK_CLS };
  }

  const tokens = (key: keyof typeof CLASS_PATTERNS): string[] =>
    classTokens(scope, CLASS_PATTERNS[key].tag, CLASS_PATTERNS[key].prefix);

  const legacyTokens = tokens('legacyHtml');
  const legacyRoot = mostCommon(legacyTokens);
  const variants = tokens('legacyHtmlVariant').filter((cls) => !legacyTokens.includes(cls));
  const legacyVariant = mostCommon(variants);

  let legacyHtml = FALLBACK_CLS.legacyHtml;
  if (legacyRoot) {
    legacyHtml = legacyVariant ? `${legacyRoot} ${legacyVariant}` : legacyRoot;
  }

  return {
    paragraph: mostCommon(tokens('paragraph')) ?? FALLBACK_CLS.paragraph,
    legacyHtml,
    relatedLink: mostCommon(tokens('relatedLink')) ?? FALLBACK_CLS.relatedLink,
  };
};

const isArticle = (value: unknown): value is AtlanticArticle =>
  isRecord(value) && Array.isArray(value.content);

/**
 * Find the full article in the page's `#__NEXT_DATA__` script. The article
 * lives inside one of the `urqlState` entries as a JSON string.
 *
 * @param doc - Document to read `#__NEXT_DATA__` from.
 * @returns The article, or `undefined` (with a warning logged) when not found.
 * @example
 * ```typescript
 * findArticleData(document)?.content.length; // 42
 * ```
 * @category Sites
 * @group The Atlantic
 * @source src/sites/theatlantic.ts
 */
export function findArticleData(doc: Document): AtlanticArticle | undefined {
  const nextDataEl = doc.querySelector('#__NEXT_DATA__');
  if (!nextDataEl) {
    log.warn('#__NEXT_DATA__ not found');
    return undefined;
  }

  let nextData: unknown;
  try {
    nextData = JSON.parse(nextDataEl.textContent ?? '');
  } catch (e) {
    log.warn('could not parse #__NEXT_DATA__', e);
    return undefined;
  }

  const urqlState = getPath(nextData, 'props', 'pageProps', 'urqlState');
  if (!isRecord(urqlState)) {
    log.warn('urqlState not found on pageProps');
    return undefined;
  }

  for (const entry of Object.values(urqlState)) {
    const data = getPath(entry, 'data');
    if (!isString(data)) continue;
    try {
      const article = getPath(JSON.parse(data), 'article');
      if (isArticle(article)) return article;
    } catch {
      log.debug('urqlState entry is not article JSON — skipping');
    }
  }

  log.warn('no urqlState entry with article.content found');
  return undefined;
}

const findContainer = (): HTMLElement | undefined => {
  const primary = document.querySelector<HTMLElement>('section[data-event-module="article body"]');
  if (primary) return primary;

  const scope = document.querySelector('.article-content-body');
  for (const section of scope?.querySelectorAll<HTMLElement>('section[class]') ?? []) {
    if ([...section.classList].some((cls) => cls.startsWith('ArticleBody_root_'))) return section;
  }
  return undefined;
};

type Renderer = (block: AtlanticBlock, cls: Readonly<AtlanticClasses>) => HTMLElement | null;

const renderers: Record<string, Renderer | undefined> = {
  ArticleParagraphContent(block, cls) {
    if (!block.innerHtml) return null;
    const p = document.createElement('p');
    p.className = cls.paragraph;
    p.setAttribute('data-flatplan-paragraph', 'true');
    p.innerHTML = block.innerHtml;
    return p;
  },
  ArticleLegacyHtml(block, cls) {
    const tag = (block.tagName ?? 'DIV').toLowerCase();
    const isVoid = VOID_TAGS.has(tag);
    if (!block.innerHtml && !isVoid) return null;

    const wrap = document.createElement(tag);
    if (block.idAttr) wrap.id = block.idAttr;
    wrap.className = block.className || cls.legacyHtml;
    if (block.style) wrap.setAttribute('style', block.style);
    if (block.innerHtml && !isVoid) {
      wrap.innerHTML = block.innerHtml;
      for (const iframe of wrap.querySelectorAll<HTMLIFrameElement>(
        'iframe[data-src]:not([src])',
      )) {
        iframe.src = iframe.dataset.src ?? '';
      }
    }
    return wrap;
  },
  ArticleRelatedContentLink(block, cls) {
    if (!block.innerHtml) return null;
    const p = document.createElement('p');
    p.className = cls.relatedLink;
    if (block.idAttr) p.id = block.idAttr;
    const position = (typeof block.index === 'number' ? block.index : 0) + 1;
    p.setAttribute('data-view-action', `view link - injected link - item ${position}`);
    p.setAttribute('data-event-element', 'injected link');
    p.setAttribute('data-event-position', String(position));
    p.innerHTML = block.innerHtml;
    return p;
  },
};

/**
 * Render one article block to a DOM node.
 *
 * @param block - A block from the article's `content` array.
 * @param cls - Class strings to apply.
 * @returns The element, or `null` for empty or unknown blocks.
 * @example
 * ```typescript
 * renderBlock({ __typename: 'ArticleParagraphContent', innerHtml: 'Hi' }, classes)?.outerHTML;
 * // '<p class="..." data-flatplan-paragraph="true">Hi</p>'
 * ```
 * @category Sites
 * @group The Atlantic
 * @source src/sites/theatlantic.ts
 */
export function renderBlock(
  block: AtlanticBlock,
  cls: Readonly<AtlanticClasses>,
): HTMLElement | null {
  const renderer = renderers[block.__typename ?? ''];
  if (!renderer) {
    log.warn('no renderer for block type:', block.__typename);
    return null;
  }
  return renderer(block, cls);
}

const performInjection = (article: AtlanticArticle, container: HTMLElement): void => {
  if (document.getElementById(REPLACEMENT_ID)) return;

  const cls = discoverClasses();
  log('using classes:', cls);

  const replacement = document.createElement('section');
  replacement.id = REPLACEMENT_ID;
  replacement.className = container.className;
  for (const attr of container.attributes) {
    if (attr.name.startsWith('data-')) replacement.setAttribute(attr.name, attr.value);
  }

  for (const block of article.content) {
    const node = renderBlock(block, cls);
    if (node) replacement.appendChild(node);
  }

  // React keeps managing the original <section>; replacing its children throws
  // NotFoundError. Hide the original and add a sibling instead.
  container.style.setProperty('display', 'none', 'important');
  container.setAttribute('aria-hidden', 'true');
  container.after(replacement);

  removeElements(['[data-zephr-feature-slug="paywall"]', '[data-zephr-outcome-label*="Paywall"]']);
  document.body.style.overflow = '';
  document.documentElement.style.overflow = '';
  log('rendered', article.content.length, 'blocks');
};

const inject = async (): Promise<void> => {
  const article = findArticleData(document);
  if (!article) return;

  const container = findContainer();
  if (!container) {
    log.warn('article body section not found in DOM');
    return;
  }

  // Wait until the article body stops mutating (≈ hydration done).
  await waitForQuiet(container, { label: 'theatlantic' });
  performInjection(article, container);
};

export const site: Site = {
  name: 'theatlantic',
  matches: ['https://www.theatlantic.com/*'],
  run() {
    onLoad(() => void inject());
  },
};
