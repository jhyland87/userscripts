import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeUserscriptMetadata } from '@userscripts/tools/metadata-test';

describeUserscriptMetadata(import.meta.url, {
  name: 'Amazon Wishlist Search',
  grants: [
    'GM.addElement',
    'GM.addStyle',
    'GM.addValueChangeListener',
    'GM.deleteValue',
    'GM.getValue',
    'GM.listValues',
    'GM.registerMenuCommand',
    'GM.setValue',
    'GM.unregisterMenuCommand',
    'unsafeWindow',
  ],
});

describe('amazon-wishlist-search @include rules', () => {
  const script = readFileSync(
    new URL('../dist/amazon-wishlist-search.user.js', import.meta.url),
    'utf8',
  );
  const includes = [...script.matchAll(/^\/\/ @include\s+(.+)$/gm)].map((m) => m[1] ?? '');

  it('targets Amazon product pages via five TLD-agnostic @include rules', () => {
    expect(includes).toHaveLength(5);
  });

  it.for(includes)('@include %s targets Amazon', (rule) => {
    expect(rule).toContain('amazon');
  });
});
