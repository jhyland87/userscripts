import { removeClassWhenFound, removeWhenFound, whenBody } from '@userscripts/lib/dom';
import type { Site } from '../types';

export const site: Site = {
  name: 'realpython',
  matches: ['https://realpython.com/*'],
  async run() {
    removeClassWhenFound('.modal-backdrop', 'show');
    removeWhenFound('lesson-player');
    removeClassWhenFound('div.show[role="dialog"]:has(div.modal-dialog)', 'show');
    const body = await whenBody();
    body.classList.remove('modal-open');
  },
};
