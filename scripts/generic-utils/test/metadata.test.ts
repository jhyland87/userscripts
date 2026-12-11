import { describeUserscriptMetadata } from '@userscripts/tools/metadata-test';

describeUserscriptMetadata(import.meta.url, {
  name: 'Generic Utils',
  grants: ['unsafeWindow'],
  matches: ['*://*/*'],
});
