import { removeOnInterval } from '@userscripts/lib/dom';
import { log as rootLog } from '@userscripts/lib/log';
import type { Site } from '../types';

const log = rootLog.withPrefix('washingtonpost');

export const site: Site = {
  name: 'washingtonpost',
  matches: ['https://www.washingtonpost.com/*'],
  run() {
    log('paywall remover active');
    removeOnInterval(
      [
        '.paywall-overlay',
        '#wall-bottom-drawer',
        '#paywall-ui-responsive-modal',
        'div[data-qa="wall-background"]',
        '#wall-bottom-drawer-container',
      ],
      500,
      () => {
        document.getElementById('__next')?.style.setProperty('position', 'relative', 'important');
        document.documentElement.style.setProperty('height', 'auto');
        document.documentElement.style.setProperty('overflow', 'auto');
        document.body?.style.setProperty('height', 'auto');
        document.body?.style.setProperty('overflow', 'auto');
        document.body?.style.setProperty('position', 'relative');

        const gridLayout = document.querySelector<HTMLElement>('div.grid-layout');
        if (gridLayout) gridLayout.inert = false;
      },
    );
  },
};
