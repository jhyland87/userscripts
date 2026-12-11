import { defineUserscriptConfig } from '@userscripts/tools/define-userscript';

export default defineUserscriptConfig(import.meta.url, {
  userscript: {
    name: 'Generic Utils',
    match: ['*://*/*'],
    'run-at': 'document-idle',
    // unsafeWindow puts the helpers on the page's own window, where the console runs.
    grant: ['unsafeWindow'],
  },
});
