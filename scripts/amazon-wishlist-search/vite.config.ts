import { readFileSync } from 'node:fs';
import { defineUserscriptConfig } from '@userscripts/tools/define-userscript';

// The @icon, from assets/icon.svg (also shown in the README). Comments and
// indentation are stripped to keep the data URI short.
const ICON_SVG = readFileSync(new URL('./assets/icon.svg', import.meta.url), 'utf8')
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/>\s+</g, '><')
  .replace(/\s+/g, ' ')
  .trim();

export default defineUserscriptConfig(import.meta.url, {
  // Same namespace as the old standalone repo, so existing installs update in place.
  legacyNamespace: 'https://github.com/jhyland87/userscript-amazon-wishlist-search',
  userscript: {
    name: 'Amazon Wishlist Search',
    icon: `data:image/svg+xml,${encodeURIComponent(ICON_SVG)}`,
    // TLD-agnostic regex @include rules (@match can't wildcard the TLD), so the
    // script works on amazon.com, .co.uk, .de, .ca, etc.
    include: [
      /^https:\/\/([a-z0-9-]+\.)?amazon\.[a-z.]+\/.+\/dp\//,
      /^https:\/\/([a-z0-9-]+\.)?amazon\.[a-z.]+\/dp\//,
      /^https:\/\/([a-z0-9-]+\.)?amazon\.[a-z.]+\/gp\/product\//,
      /^https:\/\/([a-z0-9-]+\.)?amazon\.[a-z.]+\/.+\/gp\//,
      /^https:\/\/([a-z0-9-]+\.)?amazon\.[a-z.]+\/gp\//,
    ],
    // Listed explicitly: autoGrant doesn't reliably detect `GM.x` member access.
    grant: [
      'GM.addStyle',
      'GM.getValue',
      'GM.setValue',
      'GM.unregisterMenuCommand',
      'GM.deleteValue',
      'GM.listValues',
      'GM.registerMenuCommand',
      'GM.addValueChangeListener',
      'GM.addElement',
      'unsafeWindow',
    ],
  },
});
