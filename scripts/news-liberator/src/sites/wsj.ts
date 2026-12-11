import { win } from '@userscripts/lib/env';
import { log as rootLog } from '@userscripts/lib/log';
import { guardKey, lockProp } from '@userscripts/lib/props';
import type { Site } from '../types';

const log = rootLog.withPrefix('wsj');

/** Lock the paywall flags all the way down `__NEXT_DATA__`, however it's (re)assigned. */
const lockChain = (nextData: unknown): void => {
  guardKey(nextData, 'props', (props) => {
    guardKey(props, 'pageProps', (pageProps) => {
      lockProp(pageProps, 'isFreeArticle', true);
      guardKey(pageProps, 'articleData', (articleData) => {
        lockProp(articleData, 'adsAllowed', false);
      });
    });
  });
};

export const site: Site = {
  name: 'wsj',
  matches: ['https://www.wsj.com/*'],
  run() {
    log.debug('initial __NEXT_DATA__:', Reflect.get(win, '__NEXT_DATA__'));
    guardKey(win, '__NEXT_DATA__', lockChain);
    log.debug('modified __NEXT_DATA__:', Reflect.get(win, '__NEXT_DATA__'));
  },
};
