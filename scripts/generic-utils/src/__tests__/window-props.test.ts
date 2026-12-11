// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { findCustomWindowEntries, findCustomWindowProps } from '../window-props';

afterEach(() => {
  for (const name of ['__pageData', '__pageFn', '__boom']) Reflect.deleteProperty(window, name);
});

describe('findCustomWindowProps', () => {
  it('lists globals the page added, but not browser built-ins', () => {
    Reflect.set(window, '__pageData', { a: 1 });
    Reflect.set(window, '__pageFn', () => 1);
    const names = findCustomWindowProps({ target: window });
    expect(names).toEqual(expect.arrayContaining(['__pageData', '__pageFn']));
    expect(names).not.toContain('document');
    expect(names).not.toContain('setTimeout');
  });

  it('drops globals that are native functions', () => {
    Reflect.set(window, '__pageFn', Math.max);
    expect(findCustomWindowProps({ target: window })).not.toContain('__pageFn');
  });

  it('leaves no iframe behind', () => {
    findCustomWindowProps({ target: window });
    expect(document.querySelectorAll('iframe')).toHaveLength(0);
  });
});

describe('findCustomWindowEntries', () => {
  it('returns values, and the Error for a throwing getter', () => {
    const data = { a: 1 };
    Reflect.set(window, '__pageData', data);
    Object.defineProperty(window, '__boom', {
      configurable: true,
      get: () => {
        throw new Error('nope');
      },
    });
    const entries = findCustomWindowEntries({ target: window });
    expect(entries.__pageData).toBe(data);
    expect(entries.__boom).toBeInstanceOf(Error);
  });
});
