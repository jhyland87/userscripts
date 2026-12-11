import { runnerImport } from 'vite';
import { defineUserscriptConfig } from '@userscripts/tools/define-userscript';
import type * as Registry from './src/sites/index.ts';

// Load the site registry through Vite so each site's `matches` become `@match` lines.
const { module } = await runnerImport<typeof Registry>('./src/sites/index.ts');

export default defineUserscriptConfig(import.meta.url, {
  // Same namespace as the standalone NewsLiberator project, so existing installs update in place.
  legacyNamespace: 'https://github.com/jhyland87/NewsLiberator',
  userscript: {
    name: 'News Liberator',
    icon: 'https://www.google.com/s2/favicons?sz=64&domain=nytimes.com',
    'run-at': 'document-start',
    // Page globals (__NEXT_DATA__, __preloadedData, ...) are read through unsafeWindow.
    grant: ['unsafeWindow', 'GM_log'],
    match: [...module.matchPatterns],
  },
});
