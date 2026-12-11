import { afterEach, describe, expect, it } from 'vitest';
import { win } from '../env';
import { exposeGlobal, exposeGlobals } from '../expose';

afterEach(() => {
  Reflect.deleteProperty(win, '__testA');
  Reflect.deleteProperty(win, '__testB');
});

describe('exposeGlobal', () => {
  it('installs a value on the page window', () => {
    const fn = (): number => 1;
    exposeGlobal('__testA', fn);
    expect(Reflect.get(win, '__testA')).toBe(fn);
  });

  it('exposeGlobals installs every entry', () => {
    exposeGlobals({ __testA: 1, __testB: 'two' });
    expect(Reflect.get(win, '__testA')).toBe(1);
    expect(Reflect.get(win, '__testB')).toBe('two');
  });
});
