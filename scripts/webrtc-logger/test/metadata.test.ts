import { describeUserscriptMetadata } from '@userscripts/tools/metadata-test';

describeUserscriptMetadata(import.meta.url, {
  name: 'WebRTC Logger',
  grants: ['none'],
  matches: ['*://*/*'],
});
