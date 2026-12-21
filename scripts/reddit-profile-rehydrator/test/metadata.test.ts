import { describeUserscriptMetadata } from '@userscripts/tools/metadata-test';

describeUserscriptMetadata(import.meta.url, {
  name: 'Reddit Profile Rehydrator',
  grants: [
    'GM.xmlHttpRequest',
    'GM.getValue',
    'GM.setValue',
    'GM.deleteValue',
    'GM.listValues',
    'GM.registerMenuCommand',
    'GM.addStyle',
    'GM.addElement',
  ],
  matches: ['https://www.reddit.com/*'],
});
