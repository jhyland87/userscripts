import { defineUserscriptConfig } from '@userscripts/tools/define-userscript';

export default defineUserscriptConfig(import.meta.url, {
  userscript: {
    name: 'Reddit Profile Rehydrator',
    match: ['https://www.reddit.com/*'],
    // Reddit is a single-page app, so the script must already be running when a profile is opened.
    'run-at': 'document-idle',
    connect: ['api.pullpush.io', 'arctic-shift.photon-reddit.com', 'redd.it'],
    grant: [
      'GM.xmlHttpRequest',
      'GM.getValue',
      'GM.setValue',
      'GM.deleteValue',
      'GM.listValues',
      'GM.registerMenuCommand',
      'GM.addStyle',
      'GM.addElement',
    ],
  },
});
