import { describeUserscriptMetadata } from '@userscripts/tools/metadata-test';

describeUserscriptMetadata(import.meta.url, {
  name: 'Trackpad Video Scrub',
  grants: ['none'],
  matches: ['*://*/*'],
});
