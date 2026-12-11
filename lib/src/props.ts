import { isFunction, isObjectLike } from './guards';
import { log } from './log';
import { win } from './env';

/**
 * Lock `obj[key]` to a fixed value: reads always return `value`, writes are
 * silently ignored (no throw in strict mode, unlike `writable: false`). Does
 * nothing if the page already locked the property itself.
 *
 * @param obj - Object to patch; non-objects are returned untouched.
 * @param key - Property to lock.
 * @param value - Value every read will return.
 * @returns `obj`, for chaining.
 * @example
 * ```typescript
 * const user = lockProp({}, 'isUserValid', () => true);
 * ```
 * @category Utilities
 * @group Page Globals
 * @source
 */
export function lockProp<T>(obj: T, key: PropertyKey, value: unknown): T {
  if (!isObjectLike(obj)) return obj;
  try {
    Object.defineProperty(obj, key, {
      configurable: false,
      get: () => value,
      set: () => {},
    });
  } catch {
    // Already a non-configurable property: the page locked it first.
    log.debug(`lockProp could not lock '${String(key)}'`);
  }
  return obj;
}

/**
 * Guard `host[key]`: run `onChild` on the current value now, and again on every
 * later assignment, so deeper objects get re-locked when the page swaps them.
 *
 * @param host - Object that owns the property.
 * @param key - Property to watch.
 * @param onChild - Called with the current and every newly assigned value.
 * @example
 * ```typescript
 * guardKey(window, 'tp', (tp) => lockProp(tp, 'debug', true));
 * ```
 * @category Utilities
 * @group Page Globals
 * @source
 */
export function guardKey(host: unknown, key: string, onChild: (value: unknown) => void): void {
  if (!isObjectLike(host)) return;
  let current: unknown = Reflect.get(host, key);
  onChild(current);
  try {
    Object.defineProperty(host, key, {
      configurable: true,
      enumerable: true,
      get: () => current,
      set: (value: unknown) => {
        current = value;
        onChild(value);
      },
    });
  } catch {
    // Couldn't redefine it; the value that's there has already been handled.
    log.debug(`guardKey could not redefine '${key}'`);
  }
}

/**
 * Array-like proxy that always reads empty and ignores mutations (`push`, etc.).
 *
 * @param label - Name used in debug output.
 * @returns The proxy.
 * @example
 * ```typescript
 * const adq = createSilentEmptyArray('adq');
 * adq.push('ad'); // 0
 * adq.length; // 0
 * ```
 * @category Utilities
 * @group Page Globals
 * @source
 */
export function createSilentEmptyArray(label = 'silentArray'): unknown[] {
  const mutators = new Set([
    'push',
    'pop',
    'shift',
    'unshift',
    'splice',
    'sort',
    'reverse',
    'fill',
    'copyWithin',
  ]);

  return new Proxy<unknown[]>([], {
    get(target, prop, receiver) {
      if (prop === 'length') return 0;
      if (typeof prop === 'string' && /^\d+$/.test(prop)) return undefined;
      const value: unknown = Reflect.get(target, prop, receiver);
      if (!isFunction(value) || typeof prop !== 'string' || !mutators.has(prop)) return value;
      return (...args: unknown[]) => {
        log.debug(`${label}.${prop}() blocked`, args);
        if (prop === 'push' || prop === 'unshift') return 0;
        if (prop === 'pop' || prop === 'shift') return undefined;
        if (prop === 'splice') return [];
        return receiver;
      };
    },
    set: () => true,
    defineProperty: () => true,
    deleteProperty: () => true,
  });
}

/**
 * Install a permanent silent empty array at `host[key]`; reassignment is blocked.
 *
 * @param host - Object that owns the property.
 * @param key - Property to replace.
 * @param label - Name used in debug output.
 * @example
 * ```typescript
 * guardSilentEmptyArray(window.blogherads, 'adq', 'blogherads.adq');
 * ```
 * @category Utilities
 * @group Page Globals
 * @source
 */
export function guardSilentEmptyArray(host: unknown, key: string, label = key): void {
  if (!isObjectLike(host)) return;
  const silent = createSilentEmptyArray(label);
  try {
    Object.defineProperty(host, key, {
      configurable: true,
      enumerable: true,
      get: () => silent,
      set: (value: unknown) => {
        log.debug(`${label} reassignment blocked`, value);
      },
    });
  } catch {
    lockProp(host, key, silent);
  }
}

/** Replace `proto[key]` with `replacement`; returns a function that puts the original back. */
const swapMethod = <T extends object, K extends keyof T>(
  proto: T | undefined,
  key: K,
  replacement: T[K],
): (() => void) => {
  if (!proto || typeof proto[key] !== 'function') return () => {};
  const original = proto[key];
  proto[key] = replacement;
  return () => {
    proto[key] = original;
  };
};

/** `data-paywall-inert` → `paywallInert` (the `dataset` key for a `data-*` attribute). */
const toDatasetKey = (attr: string): string =>
  attr.slice('data-'.length).replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase());

/**
 * Permanently stop the page from putting attributes on its DOM, by every route
 * the page's JavaScript has: `setAttribute`, `toggleAttribute`, `setAttributeNS`,
 * `setAttributeNode(NS)`, `attributes.setNamedItem(NS)`, `dataset.fooBar = ...`
 * (for `data-*` names), and the reflected property (`el.inert = true`). Must run
 * at document-start, before the framework loads. This beats removing the
 * attribute after the fact when React re-applies it on every render.
 *
 * Attributes that never go through those calls (set by the HTML parser,
 * `innerHTML`, `cloneNode`) are caught by a cheap MutationObserver that strips
 * them as soon as they appear.
 *
 * @param attrs - Attribute names to block, e.g. `'inert'`, `'data-paywall-inert'`.
 * @returns A function that undoes every patch and stops the observer.
 * @example
 * ```typescript
 * blockPageAttribute('inert', 'data-paywall-inert');
 * ```
 * @category Utilities
 * @group Page Globals
 * @source
 */
export function blockPageAttribute(...attrs: string[]): () => void {
  const blocked = new Set(attrs.map((attr) => attr.toLowerCase()));
  const isBlocked = (name: unknown): boolean => {
    const lowered = String(name).toLowerCase();
    return blocked.has(lowered) || blocked.has(lowered.slice(lowered.indexOf(':') + 1));
  };

  const elementProto = win.Element?.prototype;
  if (!elementProto) {
    log.warn(`blockPageAttribute(${attrs.join(', ')}): page Element prototype unavailable`);
    return () => {};
  }

  const undo: Array<() => void> = [];

  const origSetAttribute = elementProto.setAttribute;
  undo.push(
    swapMethod(elementProto, 'setAttribute', function (this: Element, name: string, value: string) {
      if (isBlocked(name)) {
        log.debug(`blocked setAttribute('${name}') on`, this);
        return;
      }
      origSetAttribute.call(this, name, value);
    }),
  );

  const origToggleAttribute = elementProto.toggleAttribute;
  undo.push(
    swapMethod(
      elementProto,
      'toggleAttribute',
      function (this: Element, name: string, force?: boolean) {
        if (isBlocked(name)) {
          log.debug(`blocked toggleAttribute('${name}') on`, this);
          return false;
        }
        return origToggleAttribute.call(this, name, force);
      },
    ),
  );

  const origSetAttributeNS = elementProto.setAttributeNS;
  undo.push(
    swapMethod(
      elementProto,
      'setAttributeNS',
      function (this: Element, namespace: string | null, name: string, value: string) {
        if (isBlocked(name)) {
          log.debug(`blocked setAttributeNS('${name}') on`, this);
          return;
        }
        origSetAttributeNS.call(this, namespace, name, value);
      },
    ),
  );

  const origSetAttributeNode = elementProto.setAttributeNode;
  undo.push(
    swapMethod(elementProto, 'setAttributeNode', function (this: Element, attr: Attr) {
      if (isBlocked(attr.name)) {
        log.debug(`blocked setAttributeNode('${attr.name}') on`, this);
        return null;
      }
      return origSetAttributeNode.call(this, attr);
    }),
  );

  const origSetAttributeNodeNS = elementProto.setAttributeNodeNS;
  undo.push(
    swapMethod(elementProto, 'setAttributeNodeNS', function (this: Element, attr: Attr) {
      if (isBlocked(attr.name)) {
        log.debug(`blocked setAttributeNodeNS('${attr.name}') on`, this);
        return null;
      }
      return origSetAttributeNodeNS.call(this, attr);
    }),
  );

  // `el.attributes.setNamedItem(attr)` writes without going through Element.
  const mapProto = win.NamedNodeMap?.prototype;
  const origSetNamedItem = mapProto?.setNamedItem;
  const origSetNamedItemNS = mapProto?.setNamedItemNS;
  undo.push(
    swapMethod(mapProto, 'setNamedItem', function (this: NamedNodeMap, attr: Attr) {
      if (isBlocked(attr.name)) return null;
      return origSetNamedItem?.call(this, attr) ?? null;
    }),
    swapMethod(mapProto, 'setNamedItemNS', function (this: NamedNodeMap, attr: Attr) {
      if (isBlocked(attr.name)) return null;
      return origSetNamedItemNS?.call(this, attr) ?? null;
    }),
  );

  // `el.dataset.paywallInert = ''` sets `data-paywall-inert` without any method call.
  const datasetKeys = new Set(
    [...blocked].filter((attr) => attr.startsWith('data-')).map(toDatasetKey),
  );
  if (datasetKeys.size > 0) {
    for (const proto of [win.HTMLElement?.prototype, win.SVGElement?.prototype]) {
      const descriptor = proto && Object.getOwnPropertyDescriptor(proto, 'dataset');
      const origGet = descriptor?.get;
      if (!proto || !descriptor || !origGet) continue;

      const proxies = new WeakMap<object, object>();
      Object.defineProperty(proto, 'dataset', {
        ...descriptor,
        get(this: Element): unknown {
          const map: unknown = origGet.call(this);
          if (!isObjectLike(map)) return map;
          let proxy = proxies.get(map);
          if (!proxy) {
            proxy = new Proxy(map, {
              set: (target, prop, value) =>
                (typeof prop === 'string' && datasetKeys.has(prop)) ||
                Reflect.set(target, prop, value),
              defineProperty: (target, prop, attrDescriptor) =>
                (typeof prop === 'string' && datasetKeys.has(prop)) ||
                Reflect.defineProperty(target, prop, attrDescriptor),
            });
            proxies.set(map, proxy);
          }
          return proxy;
        },
      });
      undo.push(() => Object.defineProperty(proto, 'dataset', descriptor));
    }
  }

  // `inert` and friends are reflected IDL properties; block `el.inert = true` too.
  const htmlProto = win.HTMLElement?.prototype;
  for (const attr of blocked) {
    if (!htmlProto || !(attr in htmlProto)) continue;
    const original = Object.getOwnPropertyDescriptor(htmlProto, attr);
    try {
      Object.defineProperty(htmlProto, attr, {
        configurable: true,
        get: () => false,
        set: () => {},
      });
      undo.push(() => {
        if (original) Object.defineProperty(htmlProto, attr, original);
        else Reflect.deleteProperty(htmlProto, attr);
      });
    } catch (e) {
      log.warn(`blockPageAttribute(${attr}): could not redefine property`, e);
    }
  }

  // Safety net for attributes that arrive without any call above (parser,
  // innerHTML, cloneNode): strip them as soon as they show up.
  const selector = [...blocked].map((attr) => `[${attr}]`).join(', ');
  const strip = (el: Element): void => {
    for (const attr of blocked) {
      if (el.hasAttribute(attr)) {
        log.debug(`stripped '${attr}' from`, el);
        el.removeAttribute(attr);
      }
    }
  };
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.target instanceof Element) strip(record.target);
      for (const added of record.addedNodes) {
        if (!(added instanceof Element)) continue;
        strip(added);
        added.querySelectorAll(selector).forEach(strip);
      }
    }
  });
  observer.observe(document, {
    attributes: true,
    attributeFilter: [...blocked],
    childList: true,
    subtree: true,
  });
  undo.push(() => observer.disconnect());

  return () => {
    for (const restore of undo.reverse()) restore();
  };
}

/**
 * Force the value of named properties no matter how the page defines them.
 *
 * Some pages hard-lock flags as non-configurable via `Object.defineProperty`,
 * so they can't be overridden afterwards. This patches `defineProperty`,
 * `Reflect.defineProperty` and `Object.defineProperties` once (at
 * document-start) and rewrites the descriptor as it is being defined, so the
 * page's own definition ends up storing OUR value.
 *
 * @param overrides - Property name to value, or to a function returning a fresh
 *   value for each definition.
 * @example
 * ```typescript
 * forcePageProperties({ NODE_ENV: 'staging', advertisingProperties: () => ({}) });
 * ```
 * @category Utilities
 * @group Page Globals
 * @source
 */
export function forcePageProperties(overrides: Readonly<Record<string, unknown>>): void {
  const rewrite = (prop: PropertyKey, descriptor: PropertyDescriptor): PropertyDescriptor => {
    if (typeof prop !== 'string' || !Object.hasOwn(overrides, prop)) return descriptor;
    const forced = overrides[prop];
    const value: unknown = isFunction(forced) ? forced() : forced;
    if ('get' in descriptor || 'set' in descriptor) {
      const { set: _set, ...rest } = descriptor;
      return { ...rest, get: () => value };
    }
    return { ...descriptor, value };
  };

  // Object.defineProperty / defineProperties return their target, so the
  // wrappers do too.
  const pageObject = win.Object;
  const origDefineProperty = pageObject.defineProperty;
  pageObject.defineProperty = function <T>(
    this: unknown,
    target: T,
    prop: PropertyKey,
    descriptor: PropertyDescriptor,
  ): T {
    Reflect.apply(origDefineProperty, this, [target, prop, rewrite(prop, descriptor)]);
    return target;
  };

  const pageReflect = win.Reflect;
  const origReflectDefine = pageReflect.defineProperty;
  pageReflect.defineProperty = function (
    this: unknown,
    target: object,
    prop: PropertyKey,
    descriptor: PropertyDescriptor,
  ): boolean {
    return origReflectDefine.call(this, target, prop, rewrite(prop, descriptor));
  };

  const origDefineProperties = pageObject.defineProperties;
  pageObject.defineProperties = function <T>(
    this: unknown,
    target: T,
    props: PropertyDescriptorMap,
  ): T {
    const patched: PropertyDescriptorMap = {};
    for (const [prop, descriptor] of Object.entries(props)) {
      patched[prop] = rewrite(prop, descriptor);
    }
    Reflect.apply(origDefineProperties, this, [target, patched]);
    return target;
  };
}
