import { onLoad, removeElements, waitForQuiet } from '@userscripts/lib/dom';
import { win } from '@userscripts/lib/env';
import { exposeGlobal } from '@userscripts/lib/expose';
import { getPath, getProp, isObjectLike, isRecord } from '@userscripts/lib/guards';
import { log as rootLog } from '@userscripts/lib/log';
import { blockPageAttribute, forcePageProperties } from '@userscripts/lib/props';
import { mostCommon } from '@userscripts/lib/tally';
import type { Site } from '../types';

const log = rootLog.withPrefix('nytimes');

/** Class strings applied to injected nodes. NYT's `css-*` hashes change per build. */
export interface NytClasses {
  column: string;
  paragraph: string;
  link: string;
  h3: string;
  blockquote: string;
  figure: string;
  figureImg: string;
  figcaption: string;
  credit: string;
  detail: string;
  rule: string;
}

/**
 * Values that were live when this was written. Used only when discovery finds
 * no live example to sample (e.g. the preview DOM has no blockquote).
 */
const FALLBACK_CLS: Readonly<NytClasses> = {
  column: 'css-53u6y8',
  paragraph: 'css-ac37hb evys1bk0',
  link: 'css-yywogo',
  h3: 'css-1dg6kl4 e1h9rw200',
  blockquote: 'css-1iyvfzz ee2lrhn0',
  figure: 'css-ozb2v3 ekv1k1y0',
  figureImg: 'css-rq4mmj',
  figcaption: 'css-1y3vjx0 e1g7ppur0',
  credit: 'css-16qhgrr e1g7ppur1',
  detail: 'css-1hh4u0i evys1bk0',
  rule: 'css-1q1n0c2',
};

/** Loose shape of an article node (block or inline) in NYT's `sprinkledBody`. */
export interface NytNode {
  __typename?: string;
  text?: string;
  url?: string;
  title?: string;
  formats?: NytNode[];
  content?: NytNode[];
  media?: NytMedia;
}

interface NytRendition {
  name?: string;
  url?: string;
  width?: number;
  height?: number;
}

interface NytMedia {
  crops?: Array<{ renditions?: NytRendition[] }>;
  altText?: string;
  credit?: string;
  caption?: { text?: string; content?: NytNode[] };
}

type Renderer = (block: NytNode, cls: Readonly<NytClasses>) => HTMLElement | null;

const IMAGE_RENDITION_PREFERENCE = ['superJumbo', 'jumbo', 'articleLarge', 'popup', 'thumbLarge'];

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

const renderInlines = (
  inlines: readonly NytNode[] | undefined,
  parent: Node,
  cls: Readonly<NytClasses>,
): void => {
  if (!Array.isArray(inlines)) return;
  for (const inline of inlines) {
    if (inline.__typename !== 'TextInline') continue;
    const formats: readonly NytNode[] = inline.formats ?? [];
    let node: Node = document.createTextNode(inline.text ?? '');

    const linkFmt = formats.find((f) => f.__typename === 'LinkFormat');
    if (formats.some((f) => f.__typename === 'ItalicFormat')) {
      const em = document.createElement('em');
      em.appendChild(node);
      node = em;
    }
    if (formats.some((f) => f.__typename === 'BoldFormat')) {
      const strong = document.createElement('strong');
      strong.appendChild(node);
      node = strong;
    }
    if (linkFmt?.url) {
      const a = el('a', cls.link);
      a.href = linkFmt.url;
      if (linkFmt.title) a.title = linkFmt.title;
      a.appendChild(node);
      node = a;
    }
    parent.appendChild(node);
  }
};

const pickRendition = (media: NytMedia): NytRendition | undefined => {
  const crops = media.crops ?? [];
  for (const name of IMAGE_RENDITION_PREFERENCE) {
    for (const crop of crops) {
      const match = crop.renditions?.find((r) => r.name === name);
      if (match) return match;
    }
  }
  return crops.find((crop) => crop.renditions?.length)?.renditions?.[0];
};

const renderChildren = (
  children: readonly NytNode[] | undefined,
  parent: HTMLElement,
  cls: Readonly<NytClasses>,
): void => {
  for (const child of children ?? []) {
    const rendered = renderers[child.__typename ?? '']?.(child, cls);
    if (rendered) parent.appendChild(rendered);
  }
};

const renderers: Record<string, Renderer | undefined> = {
  ParagraphBlock(block, cls) {
    if (!block.content?.length) return null;
    const p = el('p', cls.paragraph);
    renderInlines(block.content, p, cls);
    return p.childNodes.length ? p : null;
  },
  Heading3Block(block, cls) {
    const h = el('h3', cls.h3);
    renderInlines(block.content, h, cls);
    return h;
  },
  BlockquoteBlock(block, cls) {
    const bq = el('blockquote', cls.blockquote);
    renderChildren(block.content, bq, cls);
    return bq;
  },
  DetailBlock(block, cls) {
    const p = el('p', cls.detail);
    renderInlines(block.content, p, cls);
    return p;
  },
  RuleBlock: (_block, cls) => el('hr', cls.rule),
  ImageBlock(block, cls) {
    const media = block.media;
    if (!media?.crops) return null;
    const chosen = pickRendition(media);
    if (!chosen) return null;

    const figure = el('figure', cls.figure);
    const img = el('img', cls.figureImg);
    img.src = chosen.url ?? '';
    if (chosen.width) img.width = chosen.width;
    if (chosen.height) img.height = chosen.height;
    img.alt = media.altText ?? '';
    img.loading = 'lazy';
    figure.appendChild(img);

    const captionText = media.caption?.text?.trim();
    if (captionText || media.credit) {
      const figcap = el('figcaption', cls.figcaption);
      if (captionText) renderChildren(media.caption?.content, figcap, cls);
      if (media.credit) figcap.appendChild(el('span', cls.credit, ` ${media.credit}`));
      figure.appendChild(figcap);
    }
    return figure;
  },
  Dropzone: () => null,
  CapsuleBlock: () => null,
  HeaderBasicBlock: () => null,
};

/**
 * Render one `sprinkledBody` block to a DOM node.
 *
 * @param block - A block from NYT's `__preloadedData` article body.
 * @param cls - Class strings to apply (see {@link NytClasses}).
 * @returns The element, or `null` for empty/ignored/unknown blocks.
 * @example
 * ```typescript
 * renderBlock({ __typename: 'RuleBlock' }, FALLBACK_CLS)?.tagName; // 'HR'
 * ```
 * @category Sites
 * @group NYTimes
 * @source src/sites/nytimes.ts
 */
export function renderBlock(block: NytNode, cls: Readonly<NytClasses>): HTMLElement | null {
  const renderer = renderers[block.__typename ?? ''];
  if (!renderer) {
    log.warn('no renderer for block type:', block.__typename);
    return null;
  }
  return renderer(block, cls);
}

const isBodyWithContent = (value: unknown): value is { content: NytNode[] } =>
  isRecord(value) && Array.isArray(value.content);

/** How deep, and through how many nodes, to search `__preloadedData` for the body. */
const SEARCH_MAX_DEPTH = 8;
const SEARCH_MAX_NODES = 50_000;

/** Breadth-first search for a `sprinkledBody` anywhere in `root`, in case NYT moves it. */
const searchSprinkledBody = (root: unknown): { content: NytNode[] } | undefined => {
  const seen = new WeakSet<object>();
  const queue: Array<[unknown, number]> = [[root, 0]];
  for (let i = 0; i < queue.length && i < SEARCH_MAX_NODES; i++) {
    const [node, depth] = queue[i] ?? [undefined, 0];
    if (!isObjectLike(node) || node instanceof Node || seen.has(node)) continue;
    seen.add(node);
    const candidate = getProp(node, 'sprinkledBody');
    if (isBodyWithContent(candidate)) return candidate;
    if (depth >= SEARCH_MAX_DEPTH) continue;
    for (const key of Object.keys(node)) {
      queue.push([getProp(node, key), depth + 1]);
    }
  }
  return undefined;
};

/**
 * Find the full article body in NYT's preloaded page data. Checks the known
 * locations first, then searches the whole object, so a reshuffled payload
 * doesn't break it.
 *
 * @param preloadedData - The page's `window.__preloadedData`.
 * @returns The `sprinkledBody`, or `undefined` when not present.
 * @example
 * ```typescript
 * findSprinkledBody({ initialData: { data: { article: { sprinkledBody: { content: [] } } } } });
 * // { content: [] }
 * ```
 * @category Sites
 * @group NYTimes
 * @source src/sites/nytimes.ts
 */
export function findSprinkledBody(preloadedData: unknown): { content: NytNode[] } | undefined {
  const known = [
    getPath(preloadedData, 'initialData', 'data', 'article', 'sprinkledBody'),
    getPath(preloadedData, 'initialState', 'data', 'article', 'sprinkledBody'),
    getPath(preloadedData, 'data', 'article', 'sprinkledBody'),
  ];
  return known.find(isBodyWithContent) ?? searchSprinkledBody(preloadedData);
}

const hasCssClass = (cls: string): boolean => /(^|\s)css-/.test(cls);

/**
 * Most common full class string among elements matching `selector` in `root`.
 * Only elements carrying a hashed `css-` class are sampled, and the whole class
 * string is kept so the `css-` class stays paired with its companions.
 *
 * @param selector - Elements to sample.
 * @param root - Where to look.
 * @returns The most common class string, or `undefined` if none qualify.
 * @example
 * ```typescript
 * mostCommonClass('p', document.body); // 'css-ac37hb evys1bk0'
 * ```
 * @category Sites
 * @group NYTimes
 * @source src/sites/nytimes.ts
 */
export function mostCommonClass(selector: string, root: ParentNode): string | undefined {
  const classes: string[] = [];
  for (const node of root.querySelectorAll(selector)) {
    const cls = node.getAttribute('class');
    if (cls && hasCssClass(cls)) classes.push(cls);
  }
  return mostCommon(classes);
}

/**
 * Read the current build's class hashes off the live (preview) article DOM so
 * injected nodes match. Anything not present to sample keeps its fallback. Must
 * run BEFORE the preview column is replaced.
 */
const discoverClasses = (): NytClasses => {
  const scope =
    document.querySelector('section[name="articleBody"]') ??
    document.querySelector('[data-testid="companionColumn-0"]') ??
    document.body;

  const merged: NytClasses = { ...FALLBACK_CLS };
  merged.paragraph = mostCommonClass('p', scope) ?? merged.paragraph;
  merged.link = mostCommonClass('p a', scope) ?? merged.link;
  merged.h3 = mostCommonClass('h3', scope) ?? merged.h3;
  merged.blockquote = mostCommonClass('blockquote', scope) ?? merged.blockquote;
  merged.figure = mostCommonClass('figure', scope) ?? merged.figure;
  merged.figureImg = mostCommonClass('figure img', scope) ?? merged.figureImg;
  merged.figcaption = mostCommonClass('figcaption', scope) ?? merged.figcaption;
  merged.credit = mostCommonClass('figcaption span', scope) ?? merged.credit;
  merged.rule = mostCommonClass('hr', scope) ?? merged.rule;
  log.debug('discovered classes:', merged);
  return merged;
};

/**
 * The container holding the preview paragraphs. Walks up from a real paragraph
 * (class-independent) so a stale column hash can't break it.
 */
const findColumn = (cls: Readonly<NytClasses>): Element | null => {
  const companion = document.querySelector('[data-testid="companionColumn-0"]');
  if (!companion) return null;
  return (
    companion.querySelector('p')?.parentElement ??
    companion.querySelector(`.${cls.column}`) ??
    companion
  );
};

const clearGateway = (): void => {
  log.debug('clearing gateway');
  document.getElementById('gateway-content')?.remove();

  const gatewayContainer = document.querySelector<HTMLElement>(
    'div[data-testid="vi-gateway-container"]',
  );
  gatewayContainer?.style.setProperty('position', 'static');
  gatewayContainer?.style.setProperty('overflow', 'visible');
  gatewayContainer?.style.setProperty('height', 'auto');

  document.querySelector('div[data-testid="vi-gateway-container"]')?.lastElementChild?.remove();
  document
    .querySelector<HTMLElement>('.css-gx5sib')
    ?.style.setProperty('background', 'none', 'important');
  document.querySelector('#dock-container')?.remove();
};

/** Replace the preview paragraphs with the full article from the page's own data. */
const replaceBody = (): void => {
  const preloaded: unknown = Reflect.get(win, '__preloadedData');
  const body = findSprinkledBody(preloaded);
  if (!body) {
    const found = isRecord(preloaded)
      ? `an object with keys [${Object.keys(preloaded).join(', ')}]`
      : typeof preloaded;
    log.warn(`sprinkledBody not found; window.__preloadedData is ${found}`);
    return;
  }

  // Sample class hashes from the preview DOM before it's replaced.
  const cls = discoverClasses();
  const column = findColumn(cls);
  if (!column) {
    log.warn('companion column not found in DOM');
    return;
  }

  const frag = document.createDocumentFragment();
  for (const block of body.content) {
    const node = renderBlock(block, cls);
    if (node) frag.appendChild(node);
  }
  column.replaceChildren(frag);
  log.info('rendered', body.content.length, 'blocks');
};

/** Take the paywall gateway down. Independent of whether the body could be replaced. */
const removeGateway = (): void => {
  removeElements(['#gateway-content', '[data-testid="gateway-container"]']);
  clearGateway();
  setTimeout(clearGateway, 2000);
  document.body.style.overflow = '';
};

const inject = async (): Promise<void> => {
  // NYT hydrates client-side after `load`; wait for the DOM to settle so React
  // reconciliation can't clobber anything we change.
  await waitForQuiet(document.body, { label: 'nytimes' });

  // The gateway comes down even when the body can't be replaced (the article is
  // often already in the page, just covered).
  try {
    replaceBody();
  } catch (error) {
    log.error('replacing the article body failed', error);
  } finally {
    removeGateway();
  }
};

export const site: Site = {
  name: 'nytimes',
  matches: ['https://www.nytimes.com/*'],
  run() {
    void cookieStore.set('override-purr', 'true');
    exposeGlobal('clearGateway', clearGateway);
    exposeGlobal('config', {
      PurrDirectives: {
        overridePurr: true,
        PURR_AdConfiguration_v3: 'no-ads',
      },
      AbraConfig: { DFP_GPT_Web_Toggle_0924: {} },
    });

    // window.config.PurrDirectives.PURR_AdConfiguration_v3

    exposeGlobal('mnjs', {
      limitedAds: true,
    });
    // Patch the prototype at document-start (before React loads) so the page
    // can never apply `inert` (or the paywall's `data-paywall-inert` marker).
    blockPageAttribute('inert', 'data-paywall-inert');
    // The page locks these flags as non-configurable, so rewrite the values as
    // it defines them.
    forcePageProperties({
      ENVIRONMENT: 'stg',
      NODE_ENV: 'staging',
      PURR_ENV: 'stg',
      advertisingProperties: () => ({}),
    });
    exposeGlobal('LireUILoaded', true);
    onLoad(() => void inject());
  },
};
