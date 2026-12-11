import { win } from '@userscripts/lib/env';
import { guardKey, lockProp } from '@userscripts/lib/props';
import type { Site } from '../types';

export const site: Site = {
  name: 'latimes',
  matches: ['https://www.latimes.com/*'],
  run() {
    guardKey(win, 'meteringjs', (obj) => lockProp(obj, 'getPreview', () => true));
    guardKey(win, 'dataLayer', (obj) => lockProp(obj, 'isAccessibleForFree', true));
  },
};
