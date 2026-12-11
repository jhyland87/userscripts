import { describe, expect, it } from 'vitest';
import { describeUserscriptMetadata } from '@userscripts/tools/metadata-test';
import { readArtifact } from '@userscripts/tools/release-status';
import { metaValue, parseMetadata } from '@userscripts/tools/userscript-meta';
import { matchPatterns } from '../src/sites';

describeUserscriptMetadata(import.meta.url, {
  name: 'News Liberator',
  grants: ['unsafeWindow', 'GM_log'],
  matches: [...matchPatterns],
});

describe('news-liberator header', () => {
  const meta = parseMetadata(readArtifact('news-liberator'));

  it('has one @match per site pattern', () => {
    expect([...(meta.get('match') ?? [])].sort()).toEqual([...matchPatterns].sort());
  });

  it('runs at document-start', () => {
    expect(metaValue(meta, 'run-at')).toBe('document-start');
  });
});
