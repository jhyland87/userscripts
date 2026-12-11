import { defineUserscriptConfig } from '@userscripts/tools/define-userscript';

export default defineUserscriptConfig(import.meta.url, {
  // Namespace of the original standalone script, so an existing install is replaced, not duplicated.
  legacyNamespace: 'https://github.com/justin/trackpad-video-scrub',
  userscript: {
    name: 'Trackpad Video Scrub',
    match: ['*://*/*'],
    // Setting currentTime directly breaks Netflix playback.
    exclude: ['*://netflix.com/*', '*://*.netflix.com/*'],
    'run-at': 'document-start',
    grant: 'none',
  },
});
