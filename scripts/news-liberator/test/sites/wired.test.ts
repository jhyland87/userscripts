import { describe, expect, it } from 'vitest';
import { buildNode, buildParagraph, collectParagraphNodes } from '../../src/sites/wired';

describe('wired buildNode', () => {
  it('builds text, inline elements and flattens other tags', () => {
    expect(buildNode('hi').textContent).toBe('hi');
    expect(buildNode([]).textContent).toBe('');
    const em = buildNode(['em', 'x']);
    expect(em instanceof HTMLElement && em.outerHTML).toBe('<em>x</em>');
    const flattened = buildNode(['div', 'a', ['strong', 'b']]);
    expect(flattened.nodeType).toBe(Node.DOCUMENT_FRAGMENT_NODE);
    expect(flattened.textContent).toBe('ab');
  });

  it('strips the paywall class from inline elements', () => {
    const span = buildNode(['span', { class: 'keep paywall' }, 'x']);
    expect(span instanceof HTMLElement && span.className).toBe('keep');
  });

  it('builds internal anchors', () => {
    const a = buildNode(['a', { href: '/x', class: 'link paywall', rel: 'nofollow' }, 'go']);
    expect(a instanceof HTMLElement && a.outerHTML).toBe(
      '<a href="/x" class="link" rel="nofollow">go</a>',
    );
  });

  it('builds external anchors with tracking attributes', () => {
    const a = buildNode([
      'a',
      { href: 'https://e.com/', isExternal: true, attributes: { 'data-extra': '1' } },
      'out',
    ]);
    expect(a instanceof HTMLAnchorElement).toBe(true);
    if (!(a instanceof HTMLAnchorElement)) return;
    expect(a.className).toBe('external-link');
    expect(a.target).toBe('_blank');
    expect(a.getAttribute('data-offer-url')).toBe('https://e.com/');
    expect(a.getAttribute('data-extra')).toBe('1');
    expect(JSON.parse(a.getAttribute('data-event-click') ?? '')).toEqual({
      element: 'ExternalLink',
      outgoingURL: 'https://e.com/',
    });
  });
});

describe('wired buildParagraph', () => {
  it('builds a paragraph with mixed children', () => {
    const p = buildParagraph(['p', { class: 'body paywall' }, 'Hello ', ['strong', 'world']]);
    expect(p.outerHTML).toBe('<p class="body">Hello <strong>world</strong></p>');
  });

  it('works without an attribute object', () => {
    expect(buildParagraph(['p', 'plain']).outerHTML).toBe('<p>plain</p>');
  });
});

describe('wired collectParagraphNodes', () => {
  it('keeps only top-level paragraphs', () => {
    const body = [['p', 'a'], ['figure'], 'text', ['p', 'b']];
    expect(collectParagraphNodes(body)).toEqual([
      ['p', 'a'],
      ['p', 'b'],
    ]);
  });
});
