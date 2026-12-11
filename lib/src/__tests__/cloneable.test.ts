import { describe, expect, it } from 'vitest';
import { toCloneable } from '../cloneable';

describe('toCloneable', () => {
  it('passes primitives through and stringifies symbols', () => {
    expect(toCloneable('a')).toBe('a');
    expect(toCloneable(1)).toBe(1);
    expect(toCloneable(null)).toBeNull();
    expect(toCloneable(undefined)).toBeUndefined();
    expect(toCloneable(Symbol('s'))).toBe('Symbol(s)');
  });

  it('describes functions by name', () => {
    expect(toCloneable(function named() {})).toBe('[Function named]');
    expect(toCloneable(() => {})).toMatch(/^\[Function/);
  });

  it('describes DOM nodes instead of passing them', () => {
    const el = document.createElement('div');
    el.id = 'site-content';
    el.className = 'a b';
    expect(toCloneable(el)).toBe('<div#site-content.a.b>');
    expect(toCloneable(document.createElement('main'))).toBe('<main>');
    expect(toCloneable(document.createTextNode('x'))).toBe('[#text]');
    expect(toCloneable(document)).toBe('[#document]');
  });

  it('describes window and errors', () => {
    expect(toCloneable(window)).toBe('[Window]');
    expect(toCloneable(new TypeError('bad'))).toBe('TypeError: bad');
  });

  it('copies nested plain data and replaces functions inside it', () => {
    const input = { n: 1, list: [1, { fn() {}, el: document.body }], nested: { ok: true } };
    expect(toCloneable(input)).toEqual({
      n: 1,
      list: [1, { fn: '[Function fn]', el: '<body>' }],
      nested: { ok: true },
    });
  });

  it('handles cycles, deep nesting, unreadable getters and exotic objects', () => {
    const cyclic: Record<string, unknown> = { name: 'c' };
    cyclic.self = cyclic;
    expect(toCloneable(cyclic)).toEqual({ name: 'c', self: '[Circular]' });

    let deep: Record<string, unknown> = {};
    const root = deep;
    for (let i = 0; i < 20; i++) deep = deep.next = {};
    expect(JSON.stringify(toCloneable(root))).toContain('[Object]');

    const boom = {
      get bad() {
        throw new Error('no');
      },
      ok: 1,
    };
    expect(toCloneable(boom)).toEqual({ bad: undefined, ok: 1 });

    expect(toCloneable(new Map([[1, 2]]))).toBe('[Map(1)]');
    expect(toCloneable(new Set([1, 2]))).toBe('[Set(2)]');
    expect(toCloneable(Promise.resolve())).toBe('[Promise]');
  });

  it('caps large arrays and objects', () => {
    const big = Array.from({ length: 1000 }, (_, i) => i);
    expect(toCloneable(big)).toHaveLength(100);
    const wide = Object.fromEntries(big.map((i) => [`k${i}`, i]));
    expect(Object.keys(toCloneable(wide) as object)).toHaveLength(100);
  });

  it('survives a Proxy that throws on everything', () => {
    const hostile = new Proxy(
      {},
      {
        ownKeys() {
          throw new Error('nope');
        },
        get() {
          throw new Error('nope');
        },
      },
    );
    expect(() => toCloneable(hostile)).not.toThrow();
  });

  it('always produces something structuredClone accepts', () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    const values = [
      document.body,
      () => 1,
      new Error('e'),
      window,
      cyclic,
      Symbol('s'),
      new Map(),
      { el: document.createElement('p'), fn: () => 1 },
    ];
    for (const value of values) {
      expect(() => structuredClone(toCloneable(value))).not.toThrow();
    }
  });
});
