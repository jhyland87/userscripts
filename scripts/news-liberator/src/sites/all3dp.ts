import { removeWhenFound, styleWhenFound } from '@userscripts/lib/dom';
import type { Site } from '../types';

export const site: Site = {
  name: 'all3dp',
  matches: ['https://all3dp.com/*'],
  run() {
    removeWhenFound('div.fc-ab-dialog.fc-dialog, .fc-dialog-container, .modal-container--open');
    styleWhenFound('.root-modal-container-open, #top', 'overflow', 'scroll');
  },
};
