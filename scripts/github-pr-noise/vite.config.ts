import { defineUserscriptConfig } from '@userscripts/tools/define-userscript';

export default defineUserscriptConfig(import.meta.url, {
  userscript: {
    name: 'GitHub PR Noise Collapser',
    match: ['https://github.com/*', 'https://*.ghe.com/*'],
    // GitHub Enterprise Server hosts such as github.example.com; @match cannot express these.
    include: [/^https:\/\/github\.[^/]+\/.*$/],
    // github.com redirects a pull request's .diff to this host; see src/fetch-diff.ts.
    connect: ['github.com', 'patch-diff.githubusercontent.com'],
    'run-at': 'document-idle',
    grant: [
      'GM.addElement',
      'GM.addStyle',
      'GM.getValue',
      'GM.registerMenuCommand',
      'GM.setValue',
      'GM.xmlHttpRequest',
    ],
  },
});
