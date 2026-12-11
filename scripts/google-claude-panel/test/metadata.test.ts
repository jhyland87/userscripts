import { describeUserscriptMetadata } from '@userscripts/tools/metadata-test';

describeUserscriptMetadata(import.meta.url, {
  name: 'Google → Claude answer panel',
  grants: [
    'GM.xmlHttpRequest',
    'GM.getValue',
    'GM.setValue',
    'GM.registerMenuCommand',
    'GM.addStyle',
    'GM.addElement',
    'GM.info',
  ],
  matches: ['https://www.google.com/search*'],
});
