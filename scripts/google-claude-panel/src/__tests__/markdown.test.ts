import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '../markdown';

const html = (markdown: string): string => {
  const host = document.createElement('div');
  host.append(renderMarkdown(markdown));
  return host.innerHTML;
};

describe('renderMarkdown', () => {
  it.each([
    ['joins wrapped lines into one paragraph', 'one\ntwo\n\nthree', '<p>one two</p><p>three</p>'],
    ['renders every heading level as h3', '# A\n### B', '<h3>A</h3><h3>B</h3>'],
    ['groups bullets into one list', '- a\n* b', '<ul><li>a</li><li>b</li></ul>'],
    ['renders numbered lists', '1. a\n2. b', '<ol><li>a</li><li>b</li></ol>'],
    [
      'starts a new list when the kind changes',
      '- a\n1. b',
      '<ul><li>a</li></ul><ol><li>b</li></ol>',
    ],
    ['keeps fenced code verbatim', '```js\n**x**\n- y\n```', '<pre><code>**x**\n- y</code></pre>'],
    ['shows an unterminated fence', '```\ncode', '<pre><code>code</code></pre>'],
    [
      'renders inline code and bold',
      'a `b` **c** d',
      '<p>a <code>b</code> <strong>c</strong> d</p>',
    ],
    [
      'renders http links in a new tab',
      '[x](https://example.com/a)',
      '<p><a href="https://example.com/a" target="_blank" rel="noopener">x</a></p>',
    ],
  ])('%s', (_label, markdown, expected) => {
    expect(html(markdown)).toBe(expected);
  });

  it('never parses HTML or non-http links from the answer', () => {
    const host = document.createElement('div');
    host.append(renderMarkdown('<img src=x onerror=alert(1)> [x](javascript:alert(1))'));
    expect(host.querySelector('img, a')).toBeNull();
    expect(host.textContent).toContain('<img src=x');
  });
});
