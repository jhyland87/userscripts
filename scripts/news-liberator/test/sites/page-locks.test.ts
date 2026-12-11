import { beforeAll, describe, expect, it, vi } from 'vitest';
import { win } from '@userscripts/lib/env';
import { pianoPaywall } from '../../src/piano';
import { site as latimes } from '../../src/sites/latimes';
import { site as wsj } from '../../src/sites/wsj';

// These install guards on the (happy-dom) window once; the checks below then
// simulate the page assigning its globals afterwards, as real pages do.
beforeAll(() => {
  pianoPaywall();
  void latimes.run();
  void wsj.run();
});

describe('pianoPaywall', () => {
  it('locks tp.user and tp.util when the page assigns tp', () => {
    Reflect.set(win, 'tp', { user: { isUserValid: () => false }, util: {} });
    const tp: unknown = Reflect.get(win, 'tp');
    const user: unknown = Reflect.get(Object(tp), 'user');
    expect(Reflect.get(Object(user), 'isUserValid')()).toBe(true);
    expect(Reflect.get(Object(user), 'name')).toBe('John Jacob Jingleheimer Schmidt');
    expect(Reflect.get(Object(Reflect.get(Object(tp), 'util')), 'getAdblockStatus')()).toBe(-1);
    expect(Reflect.get(Object(tp), 'isMockMode')).toBe(true);
  });

  it('answers premium access checks locally and passes other calls through', () => {
    const original = vi.fn(() => 'original');
    Reflect.set(win, 'tp', { api: { callApi: original } });
    const api: unknown = Reflect.get(Object(Reflect.get(win, 'tp')), 'api');
    const callApi: (...args: unknown[]) => unknown = Reflect.get(Object(api), 'callApi');

    const callback = vi.fn();
    const result = callApi('/access/check', { rid: 'PREMIUM_ACCESS' }, callback);
    expect(result).toEqual({ access: { granted: true } });
    expect(callback).toHaveBeenCalledWith({ access: { granted: true } });
    expect(original).not.toHaveBeenCalled();

    expect(callApi('/other', {})).toBe('original');
    expect(original).toHaveBeenCalledOnce();
  });

  it('blocks tp.experience.execute', () => {
    const execute = vi.fn();
    Reflect.set(win, 'tp', { experience: { execute } });
    const experience: unknown = Reflect.get(Object(Reflect.get(win, 'tp')), 'experience');
    Reflect.get(Object(experience), 'execute')();
    expect(execute).not.toHaveBeenCalled();
  });

  it('silences the blogherads ad queue', () => {
    Reflect.set(win, 'blogherads', { adq: [] });
    const adq: unknown = Reflect.get(Object(Reflect.get(win, 'blogherads')), 'adq');
    expect(Array.isArray(adq) && adq.push('ad')).toBe(0);
  });

  it('treats everyone as logged in', () => {
    const isLoggedIn = vi.fn();
    const checkPianoUser: unknown = Reflect.get(win, 'checkPianoUser');
    if (typeof checkPianoUser !== 'function') throw new Error('checkPianoUser missing');
    checkPianoUser(isLoggedIn, vi.fn());
    expect(isLoggedIn).toHaveBeenCalledOnce();
  });
});

describe('latimes', () => {
  it('forces metering previews and free access', () => {
    Reflect.set(win, 'meteringjs', { getPreview: () => false });
    Reflect.set(win, 'dataLayer', { isAccessibleForFree: false });
    expect(Reflect.get(Object(Reflect.get(win, 'meteringjs')), 'getPreview')()).toBe(true);
    expect(Reflect.get(Object(Reflect.get(win, 'dataLayer')), 'isAccessibleForFree')).toBe(true);
  });
});

describe('wsj', () => {
  it('keeps the paywall flags locked however __NEXT_DATA__ is assigned', () => {
    Reflect.set(win, '__NEXT_DATA__', {
      props: { pageProps: { isFreeArticle: false, articleData: { adsAllowed: true } } },
    });
    const pageProps: unknown = Reflect.get(
      Object(Reflect.get(Object(Reflect.get(win, '__NEXT_DATA__')), 'props')),
      'pageProps',
    );
    expect(Reflect.get(Object(pageProps), 'isFreeArticle')).toBe(true);
    expect(Reflect.get(Object(Reflect.get(Object(pageProps), 'articleData')), 'adsAllowed')).toBe(
      false,
    );
  });
});
