import { win } from '@userscripts/lib/env';
import { getProp, isFunction, isObjectLike, isRecord } from '@userscripts/lib/guards';
import { log } from '@userscripts/lib/log';
import { guardKey, guardSilentEmptyArray, lockProp } from '@userscripts/lib/props';

/** Stub for `tp.experience.execute()` so the paywall can't re-initialise. */
const blockedExecute = (): void => {
  log('Blocked execution of tp.experience.execute() (paywall reinit)');
};

const lockExperience = (experience: unknown): void => {
  log.debug('lockExperience', { experience });
  if (!isRecord(experience)) return;
  lockProp(experience, 'execute', blockedExecute);
};

/**
 * Wrap `tp.api.callApi` so access checks and login calls are answered locally.
 * Anything else goes through to the original.
 */
const wrapCallApi = (originalCallApi: (...args: unknown[]) => unknown) =>
  function callApi(this: unknown, ...args: unknown[]): unknown {
    const [path, params, callback] = args;
    log.debug('wrapCallApi > callApi', { path, params, callback });

    const respond = (result: unknown): unknown => {
      if (isFunction(callback)) callback(result);
      log.debug('wrapCallApi > callApi returning', { result });
      return result;
    };

    if (path === '/access/check' && getProp(params, 'rid') === 'PREMIUM_ACCESS') {
      return respond({ access: { granted: true } });
    }
    if (path === `/${String(getProp(getProp(win, 'pn'), 'aid'))}/execution/amp/login`) {
      return respond({ code: 0, ts: Date.now() });
    }
    return Reflect.apply(originalCallApi, this, args);
  };

const lockCallApi = (api: unknown): void => {
  log.debug('lockCallApi', { api });
  const callApi = getProp(api, 'callApi');
  if (!isObjectLike(api) || !isFunction(callApi)) return;
  lockProp(api, 'callApi', wrapCallApi(callApi));
};

const lockUser = (user: unknown): void => {
  log.debug('lockUser', { user });
  if (!isRecord(user)) return;
  lockProp(user, 'isUserValid', () => true);
  lockProp(user, 'isUserConfirmed', () => true);
  lockProp(user, 'showLogin', () => log('pn.user.showLogin() was called'));
  lockProp(user, 'name', 'John Jacob Jingleheimer Schmidt');
};

const lockUtil = (util: unknown): void => {
  log.debug('lockUtil', { util });
  if (!isRecord(util)) return;
  lockProp(util, 'getAdblockStatus', () => -1);
};

const lockProtected = (protectedObj: unknown): void => {
  if (!isRecord(protectedObj)) return;
  lockProp(protectedObj, 'showNewsletterSignup', (obj: unknown) => {
    log.debug('called pn.pianoEsp.__protected__.showNewsletterSignup', obj);
    return true;
  });
  lockProp(protectedObj, 'loadCompleteMailingLists', (obj: unknown) => {
    log.debug('called pn.pianoEsp.__protected__.loadCompleteMailingLists', obj);
    return true;
  });
};

const lockPianoEsp = (pianoEsp: unknown): void => {
  if (!isRecord(pianoEsp)) return;
  guardKey(pianoEsp, '__protected__', lockProtected);
};

const lockTp = (tp: unknown): void => {
  if (!tp) return;
  log.debug('Guarding window.tp');
  guardKey(tp, 'pianoIdLite', lockUser);
  guardKey(tp, 'experience', lockExperience);
  guardKey(tp, 'pianoEsp', lockPianoEsp);
  guardKey(tp, 'api', lockCallApi);
  guardKey(tp, 'user', lockUser);
  guardKey(tp, 'util', lockUtil);
  lockProp(tp, 'debug', true);
  lockProp(tp, 'isMockMode', true);
  lockProp(tp, 'isSensitiveDataProtectionEnabled', false);
  lockProp(tp, '_isSandbox', () => {
    log.debug('tp._isSandbox called');
    return true;
  });
  lockProp(tp, 'isNonProdEndpoint', () => {
    log.debug('tp.isNonProdEndpoint called');
    return true;
  });
};

/**
 * Defeat Piano (`tp`/`pn`) paywalls: guards `window.tp` so its API reports
 * premium access and a logged-in user, silences the BlogHer ad queue, stubs
 * `checkPianoUser`, and pins RebelMouse's bootstrap data. Must run at
 * document-start so the guards are in place before the page assigns the globals.
 *
 * @example
 * ```typescript
 * export const site: Site = { name: 'wwd', matches: ['https://wwd.com/*'], run: pianoPaywall };
 * ```
 * @category Shared Utilities
 * @group Paywalls
 * @source src/piano.ts
 */
export function pianoPaywall(): void {
  guardKey(win, 'blogherads', (obj) => {
    if (!isObjectLike(obj)) return;
    log.debug('Guarding window.blogherads');
    guardSilentEmptyArray(obj, 'adq', 'blogherads.adq');
  });
  guardKey(win, 'tp', lockTp);

  lockProp(win, 'checkPianoUser', (isLoggedIn: unknown, notLoggedIn: unknown) => {
    log.debug('Called checkPianoUser', { isLoggedIn, notLoggedIn });
    if (isFunction(isLoggedIn)) isLoggedIn();
  });

  guardKey(win, 'REBELMOUSE_BOOTSTRAP_DATA', (obj) => {
    log.debug('Guarding window.REBELMOUSE_BOOTSTRAP_DATA');
    lockProp(obj, 'isUserLoggedIn', true);
    lockProp(obj, 'site', { id: 19257436, isCommunitySite: true });
    lockProp(obj, 'useRiver', true);
  });
}
