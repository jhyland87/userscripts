import { describe, expect, it } from 'vitest';
import { getArticleBody } from '../../src/sites/nikkei';

describe('nikkei getArticleBody', () => {
  it('reads the body from __NEXT_DATA__', () => {
    const data = { props: { pageProps: { data: { body: '<p>Full</p>' } } } };
    expect(getArticleBody(data)).toBe('<p>Full</p>');
  });

  it('returns undefined when missing or not a string', () => {
    expect(getArticleBody(undefined)).toBeUndefined();
    expect(getArticleBody({ props: { pageProps: { data: { body: 5 } } } })).toBeUndefined();
  });
});
