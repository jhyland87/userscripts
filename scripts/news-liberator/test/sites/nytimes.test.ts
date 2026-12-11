import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configureLog } from '@userscripts/lib/log';
import {
  findSprinkledBody,
  mostCommonClass,
  renderBlock,
  type NytClasses,
  type NytNode,
} from '../../src/sites/nytimes';

const cls: NytClasses = {
  column: 'col',
  paragraph: 'p-cls',
  link: 'a-cls',
  h3: 'h3-cls',
  blockquote: 'bq-cls',
  figure: 'fig-cls',
  figureImg: 'img-cls',
  figcaption: 'cap-cls',
  credit: 'credit-cls',
  detail: 'detail-cls',
  rule: 'rule-cls',
};

const text = (value: string, ...formats: string[]): NytNode => ({
  __typename: 'TextInline',
  text: value,
  formats: formats.map((__typename) => ({ __typename })),
});

let gm = vi.fn();

beforeEach(() => {
  gm = vi.fn();
  vi.stubGlobal('GM_log', gm);
  configureLog({ sink: 'gm' });
});

afterEach(() => vi.unstubAllGlobals());

describe('nytimes renderBlock', () => {
  it('renders paragraphs with bold, italic and link formatting', () => {
    const link: NytNode = {
      __typename: 'TextInline',
      text: 'here',
      formats: [{ __typename: 'LinkFormat', url: 'https://example.com/', title: 'T' }],
    };
    const p = renderBlock(
      {
        __typename: 'ParagraphBlock',
        content: [
          text('plain '),
          text('bold', 'BoldFormat'),
          text(' '),
          text('both', 'BoldFormat', 'ItalicFormat'),
          link,
        ],
      },
      cls,
    );
    expect(p?.tagName).toBe('P');
    expect(p?.className).toBe('p-cls');
    expect(p?.innerHTML).toBe(
      'plain <strong>bold</strong> <strong><em>both</em></strong><a class="a-cls" href="https://example.com/" title="T">here</a>',
    );
  });

  it('skips empty paragraphs and ignored block types', () => {
    expect(renderBlock({ __typename: 'ParagraphBlock', content: [] }, cls)).toBeNull();
    expect(renderBlock({ __typename: 'Dropzone' }, cls)).toBeNull();
    expect(renderBlock({ __typename: 'CapsuleBlock' }, cls)).toBeNull();
  });

  it('warns about unknown block types', () => {
    expect(renderBlock({ __typename: 'MysteryBlock' }, cls)).toBeNull();
    // Logged through GM_log by the site's own prefixed logger, as a warning.
    expect(gm.mock.lastCall?.[0]).toContain('[nytimes]');
    expect(gm.mock.lastCall?.[0]).toContain('WARN');
  });

  it('renders headings, details and rules', () => {
    expect(renderBlock({ __typename: 'Heading3Block', content: [text('H')] }, cls)?.outerHTML).toBe(
      '<h3 class="h3-cls">H</h3>',
    );
    expect(renderBlock({ __typename: 'DetailBlock', content: [text('d')] }, cls)?.className).toBe(
      'detail-cls',
    );
    expect(renderBlock({ __typename: 'RuleBlock' }, cls)?.outerHTML).toBe('<hr class="rule-cls">');
  });

  it('renders blockquotes with nested blocks', () => {
    const bq = renderBlock(
      {
        __typename: 'BlockquoteBlock',
        content: [{ __typename: 'ParagraphBlock', content: [text('q')] }],
      },
      cls,
    );
    expect(bq?.outerHTML).toBe('<blockquote class="bq-cls"><p class="p-cls">q</p></blockquote>');
  });

  describe('ImageBlock', () => {
    const media = (renditions: object[]) => ({
      crops: [{ renditions }],
      altText: 'alt',
      credit: 'Photo: X',
      caption: {
        text: 'A caption',
        content: [{ __typename: 'ParagraphBlock', content: [text('A caption')] }],
      },
    });

    it('prefers the largest named rendition and adds caption and credit', () => {
      const figure = renderBlock(
        {
          __typename: 'ImageBlock',
          media: media([
            { name: 'thumbLarge', url: 'https://x/thumb.jpg' },
            { name: 'superJumbo', url: 'https://x/big.jpg', width: 100, height: 50 },
          ]),
        },
        cls,
      );
      const img = figure?.querySelector('img');
      expect(img?.getAttribute('src')).toBe('https://x/big.jpg');
      expect(img?.alt).toBe('alt');
      expect(img?.width).toBe(100);
      expect(figure?.querySelector('figcaption p')?.textContent).toBe('A caption');
      expect(figure?.querySelector('figcaption span')?.textContent).toBe(' Photo: X');
    });

    it('falls back to the first rendition when none is preferred', () => {
      const figure = renderBlock(
        { __typename: 'ImageBlock', media: media([{ name: 'odd', url: 'https://x/odd.jpg' }]) },
        cls,
      );
      expect(figure?.querySelector('img')?.getAttribute('src')).toBe('https://x/odd.jpg');
    });

    it('returns null without usable media', () => {
      expect(renderBlock({ __typename: 'ImageBlock' }, cls)).toBeNull();
      expect(renderBlock({ __typename: 'ImageBlock', media: { crops: [] } }, cls)).toBeNull();
    });
  });
});

describe('nytimes findSprinkledBody', () => {
  const body = { content: [{ __typename: 'RuleBlock' }] };

  it.each([
    ['initialData', { initialData: { data: { article: { sprinkledBody: body } } } }],
    ['initialState', { initialState: { data: { article: { sprinkledBody: body } } } }],
    ['data', { data: { article: { sprinkledBody: body } } }],
  ])('finds it under %s', (_label, root) => {
    expect(findSprinkledBody(root)).toBe(body);
  });

  it('finds it when NYT nests the payload somewhere new', () => {
    const root = { a: { b: [{ c: { article: { sprinkledBody: body } } }] } };
    expect(findSprinkledBody(root)).toBe(body);
  });

  it('survives cycles and unreadable getters while searching', () => {
    const cyclic: Record<string, unknown> = { deep: {} };
    cyclic.self = cyclic;
    Object.defineProperty(cyclic, 'boom', {
      enumerable: true,
      get() {
        throw new Error('nope');
      },
    });
    expect(findSprinkledBody(cyclic)).toBeUndefined();
    cyclic.ok = { sprinkledBody: body };
    expect(findSprinkledBody(cyclic)).toBe(body);
  });

  it('returns undefined when absent or malformed', () => {
    expect(findSprinkledBody(undefined)).toBeUndefined();
    expect(findSprinkledBody({ data: { article: { sprinkledBody: {} } } })).toBeUndefined();
  });
});

describe('nytimes mostCommonClass', () => {
  it('returns the most common full class string that has a css- class', () => {
    document.body.innerHTML = `
      <p class="css-aaa evys1"></p><p class="css-aaa evys1"></p><p class="css-bbb"></p>
      <p class="plain"></p><p class="plain"></p><p class="plain"></p>`;
    expect(mostCommonClass('p', document.body)).toBe('css-aaa evys1');
  });

  it('returns undefined when nothing qualifies', () => {
    document.body.innerHTML = '<p class="plain"></p><p></p>';
    expect(mostCommonClass('p', document.body)).toBeUndefined();
  });
});
