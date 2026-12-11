import type { Site } from '../types';

export const site: Site = {
  name: 'dailyprogress',
  matches: ['https://www.dailyprogress.com/*'],
  run() {
    if (document.body?.dataset?.assetUuid) {
      sessionStorage.setItem(`tnt.gift.${document.body.dataset.assetUuid}`, 'true');
    }
  },
};
