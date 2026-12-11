import { removeElements } from '@userscripts/lib/dom';
import { win } from '@userscripts/lib/env';
import { log as rootLog } from '@userscripts/lib/log';
import { lockProp } from '@userscripts/lib/props';
import type { Site } from '../types';

const log = rootLog.withPrefix('dailymail');

const trueFn = (): boolean => true;
const falseFn = (): boolean => false;

/** Object whose writes are ignored and whose reads return `fixedValues` entries. */
const silentObject = (fixedValues: Readonly<Record<string, unknown>> = {}): object =>
  new Proxy(
    {},
    {
      set: () => true,
      get: (_target, prop) => (typeof prop === 'string' ? fixedValues[prop] : undefined),
      defineProperty: () => true,
      deleteProperty: () => true,
    },
  );

/** Page globals pinned to "not paywalled / entitled". */
const LOCKED_GLOBALS: Readonly<Record<string, unknown>> = {
  isAdFreeEntitled: trueFn,
  getIsPaywalledForCountry: falseFn,
  getPaywallStatus: falseFn,
  getPageIsPaywalledForUserIgnoringSubscription: falseFn,
  getPageIsPaywalledForUserIncludingSubscription: falseFn,
  getDoesUserHaveRequiredEntitlementsAsync: () => Promise.resolve(true),
  getIsPaywallSubscriber: falseFn,
  getIsPaywallEligible: falseFn,
  adsMVTResults: falseFn,
  molSophiDecisionPromise: Promise.resolve(false),
  molSophiPaywallOutcome: silentObject({ isPaywalled: false }),
  molSophiConsentUsed: '',
  process: silentObject({ env: silentObject({ NODE_ENV: 'dev' }) }),
};

/** localStorage entries the page may not change or remove. */
const LOCKED_KEYS: Readonly<Record<string, string>> = { loglevel: 'DEBUG' };

const lockGlobals = (): void => {
  for (const [name, value] of Object.entries(LOCKED_GLOBALS)) {
    log.debug(`locking window.${name}`);
    lockProp(win, name, value);
  }
};

const updateDom = (): void => {
  if (!document.body) return;
  document.body.classList.remove('is-paywalled-article');

  const paywalledContainer = document.getElementById('apple-pay-iframe-container');
  if (!paywalledContainer) return;
  paywalledContainer.remove();

  for (const elem of document.querySelectorAll<HTMLElement>('div[itemprop="articleBody"]')) {
    elem.style.setProperty('overflow', 'auto', 'important');
    elem.style.setProperty('max-height', 'none', 'important');
  }
};

const patchLocalStorage = (): void => {
  for (const [key, value] of Object.entries(LOCKED_KEYS)) {
    Storage.prototype.setItem.call(localStorage, key, value);
  }

  const originalSetItem = Storage.prototype.setItem;
  const originalRemoveItem = Storage.prototype.removeItem;
  const originalClear = Storage.prototype.clear;

  Storage.prototype.removeItem = function (this: Storage, key: string): void {
    if (this === localStorage && key in LOCKED_KEYS) return;
    originalRemoveItem.call(this, key);
  };

  Storage.prototype.clear = function (this: Storage): void {
    if (this !== localStorage) {
      originalClear.call(this);
      return;
    }
    const preserved = new Map<string, string>();
    for (const key of Object.keys(LOCKED_KEYS)) {
      const value = localStorage.getItem(key);
      if (value !== null) preserved.set(key, value);
    }
    originalClear.call(this);
    for (const [key, value] of preserved) {
      originalSetItem.call(localStorage, key, value);
    }
  };

  Object.defineProperty(Storage.prototype, 'setItem', {
    value: function (this: Storage, key: string, value: string): void {
      if (this === localStorage && key in LOCKED_KEYS) return;
      originalSetItem.call(this, key, value);
    },
    writable: false,
    configurable: false,
    enumerable: true,
  });
};

export const site: Site = {
  name: 'dailymail',
  matches: ['https://www.dailymail.com/*'],
  run() {
    lockGlobals();
    updateDom();
    setInterval(updateDom, 250);
    patchLocalStorage();
    removeElements('.adHolder');
  },
};
