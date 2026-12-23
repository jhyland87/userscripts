import { defineUserscriptConfig } from '@userscripts/tools/define-userscript';

export default defineUserscriptConfig(import.meta.url, {
  userscript: {
    name: 'WebRTC Logger',
    match: ['*://*/*'],
    'run-at': 'document-start',
    grant: 'none',
  },
});
