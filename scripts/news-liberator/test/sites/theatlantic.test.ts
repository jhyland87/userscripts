import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configureLog } from '@userscripts/lib/log';
import { findArticleData, renderBlock, type AtlanticClasses } from '../../src/sites/theatlantic';

const cls: AtlanticClasses = { paragraph: 'para', legacyHtml: 'legacy', relatedLink: 'related' };

const setNextData = (data: unknown): void => {
  document.body.innerHTML = `<script id="__NEXT_DATA__" type="application/json">${
    typeof data === 'string' ? data : JSON.stringify(data)
  }</script>`;
};

let gm = vi.fn();

beforeEach(() => {
  document.body.innerHTML = '';
  gm = vi.fn();
  vi.stubGlobal('GM_log', gm);
  configureLog({ sink: 'gm' });
});

afterEach(() => vi.unstubAllGlobals());

describe('theatlantic findArticleData', () => {
  const article = { content: [{ __typename: 'ArticleParagraphContent', innerHtml: 'Hi' }] };

  it('finds the article inside a JSON-string urqlState entry', () => {
    setNextData({
      props: {
        pageProps: {
          urqlState: {
            a: { data: 'not json' },
            b: { data: JSON.stringify({ other: true }) },
            c: { data: JSON.stringify({ article }) },
          },
        },
      },
    });
    expect(findArticleData(document)).toEqual(article);
  });

  it('returns undefined when #__NEXT_DATA__ is missing or unparseable', () => {
    expect(findArticleData(document)).toBeUndefined();
    setNextData('{nope');
    expect(findArticleData(document)).toBeUndefined();
  });

  it('returns undefined when there is no urqlState or no article', () => {
    setNextData({ props: { pageProps: {} } });
    expect(findArticleData(document)).toBeUndefined();
    setNextData({ props: { pageProps: { urqlState: { a: { data: '{}' } } } } });
    expect(findArticleData(document)).toBeUndefined();
  });
});

describe('theatlantic renderBlock', () => {
  it('renders paragraphs', () => {
    const p = renderBlock({ __typename: 'ArticleParagraphContent', innerHtml: 'A <b>b</b>' }, cls);
    expect(p?.outerHTML).toBe('<p class="para" data-flatplan-paragraph="true">A <b>b</b></p>');
  });

  it('renders legacy HTML, falling back to the default class', () => {
    const div = renderBlock(
      { __typename: 'ArticleLegacyHtml', innerHtml: '<i>x</i>', idAttr: 'i1' },
      cls,
    );
    expect(div?.outerHTML).toBe('<div id="i1" class="legacy"><i>x</i></div>');
    const custom = renderBlock(
      {
        __typename: 'ArticleLegacyHtml',
        tagName: 'ASIDE',
        innerHtml: 'x',
        className: 'mine',
        style: 'color:red',
      },
      cls,
    );
    expect(custom?.tagName).toBe('ASIDE');
    expect(custom?.className).toBe('mine');
    expect(custom?.getAttribute('style')).toBe('color:red');
  });

  it('allows void tags without HTML, and skips other empty blocks', () => {
    expect(renderBlock({ __typename: 'ArticleLegacyHtml', tagName: 'HR' }, cls)?.tagName).toBe(
      'HR',
    );
    expect(renderBlock({ __typename: 'ArticleLegacyHtml' }, cls)).toBeNull();
    expect(renderBlock({ __typename: 'ArticleParagraphContent' }, cls)).toBeNull();
  });

  it('restores lazy iframe sources', () => {
    const div = renderBlock(
      { __typename: 'ArticleLegacyHtml', innerHtml: '<iframe data-src="https://x/y"></iframe>' },
      cls,
    );
    expect(div?.querySelector('iframe')?.getAttribute('src')).toBe('https://x/y');
  });

  it('renders related-content links with position attributes', () => {
    const p = renderBlock(
      { __typename: 'ArticleRelatedContentLink', innerHtml: 'see', index: 2, idAttr: 'r' },
      cls,
    );
    expect(p?.className).toBe('related');
    expect(p?.id).toBe('r');
    expect(p?.getAttribute('data-event-position')).toBe('3');
    expect(p?.getAttribute('data-view-action')).toBe('view link - injected link - item 3');
  });

  it('warns about unknown block types', () => {
    expect(renderBlock({ __typename: 'Mystery' }, cls)).toBeNull();
    // Logged through GM_log by the site's own prefixed logger, as a warning.
    expect(gm.mock.lastCall?.[0]).toContain('[theatlantic]');
    expect(gm.mock.lastCall?.[0]).toContain('WARN');
  });
});
