import { describeUserscriptMetadata } from '@userscripts/tools/metadata-test';

describeUserscriptMetadata(import.meta.url, {
  name: 'GitHub PR Noise Collapser',
  grants: [
    'GM.addElement',
    'GM.addStyle',
    'GM.getValue',
    'GM.registerMenuCommand',
    'GM.setValue',
    'GM.xmlHttpRequest',
  ],
  matches: ['https://github.com/*', 'https://*.ghe.com/*'],
});
