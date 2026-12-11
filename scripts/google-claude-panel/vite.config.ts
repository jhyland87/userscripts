import { defineUserscriptConfig } from '@userscripts/tools/define-userscript';

export default defineUserscriptConfig(import.meta.url, {
  // Namespace of the original standalone script, so an existing install is replaced, not duplicated.
  legacyNamespace: 'https://github.com/jhyland',
  userscript: {
    name: 'Google → Claude answer panel',
    match: ['https://www.google.com/search*'],
    // The udm=14 redirect has to happen before Google renders anything.
    'run-at': 'document-start',
    connect: ['claude.ai', 'api.anthropic.com'],
    grant: [
      'GM.xmlHttpRequest',
      'GM.getValue',
      'GM.setValue',
      'GM.registerMenuCommand',
      'GM.addStyle',
      'GM.addElement',
      'GM.info',
    ],
  },
});
