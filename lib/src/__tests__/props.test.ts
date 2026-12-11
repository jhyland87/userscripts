import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { win } from '../env';
import {
  blockPageAttribute,
  createSilentEmptyArray,
  forcePageProperties,
  guardKey,
  guardSilentEmptyArray,
  lockProp,
} from '../props';

beforeEach(() => {});

describe('lockProp', () => {
  it('pins reads and ignores writes', () => {
    const obj: Record<string, unknown> = {};
    expect(lockProp(obj, 'flag', true)).toBe(obj);
    obj.flag = false;
    expect(obj.flag).toBe(true);
  });

  it('passes non-objects through untouched', () => {
    expect(lockProp(undefined, 'x', 1)).toBeUndefined();
    expect(lockProp('str', 'x', 1)).toBe('str');
  });

  it('keeps the first lock when locked again', () => {
    const obj: Record<string, unknown> = {};
    lockProp(obj, 'k', 1);
    expect(() => lockProp(obj, 'k', 2)).not.toThrow();
    expect(obj.k).toBe(1);
  });
});

describe('guardKey', () => {
  it('applies onChild to the current value and every reassignment', () => {
    const host: Record<string, unknown> = { child: { n: 1 } };
    const seen: unknown[] = [];
    guardKey(host, 'child', (value) => seen.push(value));
    host.child = { n: 2 };
    expect(seen).toEqual([{ n: 1 }, { n: 2 }]);
    expect(host.child).toEqual({ n: 2 });
  });

  it('works when the key does not exist yet', () => {
    const host: Record<string, unknown> = {};
    const onChild = vi.fn();
    guardKey(host, 'later', onChild);
    expect(onChild).toHaveBeenLastCalledWith(undefined);
    host.later = 5;
    expect(onChild).toHaveBeenLastCalledWith(5);
  });

  it('ignores non-object hosts', () => {
    const onChild = vi.fn();
    guardKey(undefined, 'x', onChild);
    expect(onChild).not.toHaveBeenCalled();
  });
});

describe('createSilentEmptyArray', () => {
  it('always reads empty and ignores mutation', () => {
    const arr = createSilentEmptyArray('t');
    expect(arr.push('a', 'b')).toBe(0);
    expect(arr.unshift('c')).toBe(0);
    expect(arr.pop()).toBeUndefined();
    expect(arr.splice(0, 1)).toEqual([]);
    arr[0] = 'x';
    expect(arr.length).toBe(0);
    expect(arr[0]).toBeUndefined();
  });

  it('still supports read-only methods', () => {
    expect(createSilentEmptyArray().map((x) => x)).toEqual([]);
  });
});

describe('guardSilentEmptyArray', () => {
  it('replaces the property and blocks reassignment', () => {
    const host: Record<string, unknown> = { adq: [1, 2, 3] };
    guardSilentEmptyArray(host, 'adq', 'host.adq');
    expect(Array.isArray(host.adq) && host.adq.length).toBe(0);
    host.adq = ['new'];
    expect(Array.isArray(host.adq) && host.adq.length).toBe(0);
  });
});

describe('blockPageAttribute', () => {
  let undo: () => void = () => {};

  afterEach(() => {
    undo();
    document.body.innerHTML = '';
  });

  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('blocks setAttribute and toggleAttribute for that name only', () => {
    undo = blockPageAttribute('data-blocked');
    const el = document.createElement('div');
    el.setAttribute('data-blocked', 'yes');
    el.toggleAttribute('data-blocked', true);
    el.setAttribute('data-ok', 'yes');
    expect(el.hasAttribute('data-blocked')).toBe(false);
    expect(el.getAttribute('data-ok')).toBe('yes');
    expect(el.toggleAttribute('data-other', true)).toBe(true);
  });

  it('blocks several attributes with a single patch, whatever the case', () => {
    undo = blockPageAttribute('inert', 'data-paywall-inert');
    const el = document.createElement('div');
    el.setAttribute('inert', '');
    el.setAttribute('DATA-PAYWALL-INERT', 'true');
    el.toggleAttribute('data-paywall-inert', true);
    el.setAttribute('data-fine', '1');
    expect(el.hasAttribute('inert')).toBe(false);
    expect(el.hasAttribute('data-paywall-inert')).toBe(false);
    expect(el.getAttribute('data-fine')).toBe('1');
  });

  it('blocks setAttributeNS', () => {
    undo = blockPageAttribute('data-paywall-inert');
    const el = document.createElement('div');
    el.setAttributeNS(null, 'data-paywall-inert', '');
    expect(el.hasAttribute('data-paywall-inert')).toBe(false);
  });

  it('blocks setAttributeNode and attributes.setNamedItem', () => {
    undo = blockPageAttribute('data-paywall-inert');
    const el = document.createElement('div');
    const viaNode = document.createAttribute('data-paywall-inert');
    expect(el.setAttributeNode(viaNode)).toBeNull();
    const viaMap = document.createAttribute('data-paywall-inert');
    expect(el.attributes.setNamedItem(viaMap)).toBeNull();
    expect(el.hasAttribute('data-paywall-inert')).toBe(false);

    const ok = document.createAttribute('data-ok');
    el.setAttributeNode(ok);
    expect(el.hasAttribute('data-ok')).toBe(true);
  });

  it('blocks writes through dataset, but not other dataset keys', () => {
    undo = blockPageAttribute('data-paywall-inert');
    const el = document.createElement('div');
    el.dataset.paywallInert = '';
    el.dataset.fine = '1';
    expect(el.hasAttribute('data-paywall-inert')).toBe(false);
    expect(el.dataset.fine).toBe('1');
    expect(el.getAttribute('data-fine')).toBe('1');
    expect(el.dataset).toBe(el.dataset);
  });

  it('strips attributes that arrive via innerHTML, cloneNode and parsing', async () => {
    undo = blockPageAttribute('inert', 'data-paywall-inert');
    document.body.innerHTML = '<section data-paywall-inert="true"><p inert>x</p></section>';
    const clone = document.createElement('div');
    clone.innerHTML = '<span inert></span>';
    document.body.append(clone.cloneNode(true));
    await tick();
    expect(document.querySelector('[data-paywall-inert]')).toBeNull();
    expect(document.querySelector('[inert]')).toBeNull();
    expect(document.querySelectorAll('section, p, span')).toHaveLength(3);
  });

  it('strips an attribute written by a route we do not intercept', async () => {
    const rawSetAttribute = Element.prototype.setAttribute; // captured before patching
    const el = document.createElement('div');
    document.body.append(el);
    undo = blockPageAttribute('data-paywall-inert');
    rawSetAttribute.call(el, 'data-paywall-inert', '');
    expect(el.hasAttribute('data-paywall-inert')).toBe(true);
    await tick();
    expect(el.hasAttribute('data-paywall-inert')).toBe(false);
  });

  it('undoes every patch', async () => {
    undo = blockPageAttribute('data-paywall-inert');
    undo();
    const el = document.createElement('div');
    el.setAttribute('data-paywall-inert', '');
    el.dataset.paywallInert = 'x';
    document.body.append(el);
    await tick();
    expect(el.getAttribute('data-paywall-inert')).toBe('x');
  });
});

describe('forcePageProperties', () => {
  const pageObject = win.Object;
  const pageReflect = win.Reflect;
  const originals = {
    defineProperty: pageObject.defineProperty,
    defineProperties: pageObject.defineProperties,
    reflectDefine: pageReflect.defineProperty,
  };

  afterEach(() => {
    pageObject.defineProperty = originals.defineProperty;
    pageObject.defineProperties = originals.defineProperties;
    pageReflect.defineProperty = originals.reflectDefine;
  });

  it('rewrites data descriptors for named properties only', () => {
    forcePageProperties({ ENV: 'staging', FRESH: () => ({}) });
    const target: Record<string, unknown> = {};
    const result = pageObject.defineProperty(target, 'ENV', { value: 'prod' });
    pageObject.defineProperty(target, 'OTHER', { value: 'prod' });
    pageObject.defineProperty(target, 'FRESH', { value: 'x' });
    expect(result).toBe(target);
    expect(target.ENV).toBe('staging');
    expect(target.OTHER).toBe('prod');
    expect(target.FRESH).toEqual({});
  });

  it('rewrites accessor descriptors, even non-configurable ones', () => {
    forcePageProperties({ ENV: 'staging' });
    const target: Record<string, unknown> = {};
    pageObject.defineProperty(target, 'ENV', { get: () => 'prod', configurable: false });
    expect(target.ENV).toBe('staging');
  });

  it('also covers Reflect.defineProperty and Object.defineProperties', () => {
    forcePageProperties({ ENV: 'staging' });
    const viaReflect: Record<string, unknown> = {};
    expect(pageReflect.defineProperty(viaReflect, 'ENV', { value: 'prod' })).toBe(true);
    expect(viaReflect.ENV).toBe('staging');

    const viaMany: Record<string, unknown> = {};
    pageObject.defineProperties(viaMany, { ENV: { value: 'prod' }, KEEP: { value: 1 } });
    expect(viaMany.ENV).toBe('staging');
    expect(viaMany.KEEP).toBe(1);
  });
});
