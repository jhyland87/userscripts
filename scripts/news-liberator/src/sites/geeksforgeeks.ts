import { onElement } from '@userscripts/lib/dom';
import { log as rootLog } from '@userscripts/lib/log';
import type { Site } from '../types';

const log = rootLog.withPrefix('geeksforgeeks');

export const site: Site = {
  name: 'geeksforgeeks',
  matches: ['https://www.geeksforgeeks.org/*'],
  run() {
    onElement(
      '#ad-blocker-div-continue-btn',
      (button) => {
        log.debug('clicking continue button');
        button.click();
      },
      { persistent: false },
    );
  },
};
