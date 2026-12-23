import { configureLog, log } from '@userscripts/lib/log';
import { installOn } from './hooks';
import { getRecords, summarize } from './tracker';

configureLog({ scopes: ['WebRTC Logger'] });
installOn(window);

// `@grant none` runs in the page's own context, so this lands on the page window.
Reflect.set(window, 'webrtcLogger', {
  connections: getRecords,
  summary: (): void => {
    log.table(summarize());
  },
});
