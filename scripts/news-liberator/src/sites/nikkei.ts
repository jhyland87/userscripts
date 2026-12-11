import { removeElements } from '@userscripts/lib/dom';
import { win } from '@userscripts/lib/env';
import { getPath, isString } from '@userscripts/lib/guards';
import { log as rootLog } from '@userscripts/lib/log';
import type { Site } from '../types';

const log = rootLog.withPrefix('nikkei');

/**
 * Pull the full article HTML out of Nikkei's `__NEXT_DATA__` payload.
 *
 * @param nextData - The page's `__NEXT_DATA__` value.
 * @returns The article body HTML, or `undefined` when it isn't there.
 * @example
 * ```typescript
 * getArticleBody({ props: { pageProps: { data: { body: '<p>Hi</p>' } } } }); // '<p>Hi</p>'
 * getArticleBody({}); // undefined
 * ```
 * @category Sites
 * @group Nikkei
 * @source src/sites/nikkei.ts
 */
export function getArticleBody(nextData: unknown): string | undefined {
  const body = getPath(nextData, 'props', 'pageProps', 'data', 'body');
  return isString(body) ? body : undefined;
}

export const site: Site = {
  name: 'nikkei',
  matches: ['https://*.nikkei.com/*'],
  run() {
    setTimeout(() => {
      removeElements([
        '.FadeOverlay_fadeOverlay__W0oFP',
        '#paywall-offer',
        '#pianoj_ribbon_cookie',
      ]);
      const body = getArticleBody(Reflect.get(win, '__NEXT_DATA__'));
      const target = document.querySelector('.articleBody-Feature');
      if (!body || !target) return;
      log.debug('injecting article body');
      target.innerHTML = body;
    }, 1000);
  },
};
