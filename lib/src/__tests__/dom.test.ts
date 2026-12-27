import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  findTextNode,
  onElement,
  onLoad,
  removeClassWhenFound,
  removeElements,
  removeOnInterval,
  removeWhenFound,
  styleWhenFound,
  waitForElem,
  waitForQuiet,
  whenBody,
} from '../dom';
import { log } from '../log';

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

beforeEach(() => {
  document.body.innerHTML = '';
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('whenBody', () => {
  it('resolves with the body when it exists', async () => {
    expect(await whenBody()).toBe(document.body);
  });
});

describe('waitForElem', () => {
  it('resolves immediately for an existing element', async () => {
    document.body.innerHTML = '<div id="a"></div>';
    expect(await waitForElem('#a')).toBe(document.getElementById('a'));
  });

  it('resolves when the element is added later', async () => {
    const pending = waitForElem('#late', { verbose: true });
    await tick();
    const el = document.createElement('div');
    el.id = 'late';
    document.body.appendChild(el);
    expect(await pending).toBe(el);
  });
});

describe('removeElements', () => {
  it('removes everything matching any selector and counts them', () => {
    document.body.innerHTML = '<p class="a"></p><p class="b"></p><p class="c"></p>';
    expect(removeElements(['.a', '.b'])).toBe(2);
    expect(document.body.children).toHaveLength(1);
  });

  it('accepts a single selector string and a context', () => {
    document.body.innerHTML = '<div id="ctx"><i></i></div><i></i>';
    const ctx = document.getElementById('ctx') ?? document.body;
    expect(removeElements('i', ctx)).toBe(1);
    expect(document.querySelectorAll('i')).toHaveLength(1);
  });

  it('returns 0 when nothing matches', () => {
    expect(removeElements('.nope')).toBe(0);
  });
});

describe('removeOnInterval', () => {
  it('removes elements on each tick and calls onTick', () => {
    vi.useFakeTimers();
    const onTick = vi.fn();
    const id = removeOnInterval('.x', 100, onTick);
    document.body.innerHTML = '<div class="x"></div>';
    vi.advanceTimersByTime(100);
    expect(document.querySelector('.x')).toBeNull();
    document.body.innerHTML = '<div class="x"></div>';
    vi.advanceTimersByTime(100);
    expect(document.querySelector('.x')).toBeNull();
    expect(onTick).toHaveBeenCalledTimes(2);
    clearInterval(id);
  });
});

describe('onElement', () => {
  it('handles elements already in the page', async () => {
    document.body.innerHTML = '<i class="x"></i><i class="x"></i>';
    const callback = vi.fn();
    const stop = onElement('.x', callback);
    await tick();
    expect(callback).toHaveBeenCalledTimes(2);
    stop();
  });

  it('keeps watching and handles elements created again (persistent)', async () => {
    const callback = vi.fn((el: Element) => el.remove());
    const stop = onElement('.popup', callback);
    for (let i = 0; i < 3; i++) {
      document.body.insertAdjacentHTML('beforeend', '<div class="popup"></div>');
      await tick();
    }
    expect(callback).toHaveBeenCalledTimes(3);
    expect(document.querySelector('.popup')).toBeNull();
    stop();
  });

  it('handles each element only once', async () => {
    document.body.innerHTML = '<div class="x"></div>';
    const callback = vi.fn();
    const stop = onElement('.x', callback);
    await tick();
    document.body.insertAdjacentHTML('beforeend', '<p></p>');
    await tick();
    expect(callback).toHaveBeenCalledOnce();
    stop();
  });

  it('stops after the first match when persistent is false', async () => {
    document.body.innerHTML = '<i class="x"></i><i class="x"></i>';
    const callback = vi.fn();
    onElement('.x', callback, { persistent: false });
    await tick();
    document.body.insertAdjacentHTML('beforeend', '<i class="x"></i>');
    await tick();
    expect(callback).toHaveBeenCalledOnce();
  });

  it('stops when the returned function is called', async () => {
    const callback = vi.fn();
    const stop = onElement('.x', callback);
    await tick();
    stop();
    document.body.innerHTML = '<i class="x"></i>';
    await tick();
    expect(callback).not.toHaveBeenCalled();
  });

  it('logs a failing callback and keeps going', async () => {
    const error = vi.spyOn(log, 'error').mockImplementation(() => {});
    document.body.innerHTML = '<i class="x"></i><i class="x"></i>';
    const callback = vi.fn(() => {
      throw new Error('boom');
    });
    const stop = onElement('.x', callback);
    await tick();
    expect(callback).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledTimes(2);
    stop();
  });
});

describe('*WhenFound helpers', () => {
  it('removeWhenFound removes every selector in a comma list, now and later', async () => {
    document.body.innerHTML = '<div class="a"></div>';
    const stop = removeWhenFound('.a, .b, .c');
    await tick();
    document.body.insertAdjacentHTML('beforeend', '<div class="b"></div><div class="c"></div>');
    await tick();
    document.body.insertAdjacentHTML('beforeend', '<div class="a"></div>');
    await tick();
    expect(document.body.children).toHaveLength(0);
    stop();
  });

  it('styleWhenFound sets the inline style', async () => {
    document.body.innerHTML = '<div id="t"></div>';
    const stop = styleWhenFound('#t', 'overflow', 'scroll', 'important');
    await tick();
    const style = document.getElementById('t')?.style;
    expect(style?.getPropertyValue('overflow')).toBe('scroll');
    expect(style?.getPropertyPriority('overflow')).toBe('important');
    stop();
  });

  it('removeClassWhenFound removes just that class', async () => {
    document.body.innerHTML = '<div id="t" class="show keep"></div>';
    const stop = removeClassWhenFound('#t', 'show');
    await tick();
    expect(document.getElementById('t')?.className).toBe('keep');
    stop();
  });
});

describe('onLoad', () => {
  it('runs immediately when the document is already complete', () => {
    const fn = vi.fn();
    Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
    onLoad(fn);
    expect(fn).toHaveBeenCalledOnce();
    Reflect.deleteProperty(document, 'readyState');
  });

  it('waits for the load event otherwise', () => {
    const fn = vi.fn();
    Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
    onLoad(fn);
    expect(fn).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('load'));
    expect(fn).toHaveBeenCalledOnce();
    Reflect.deleteProperty(document, 'readyState');
  });
});

describe('waitForQuiet', () => {
  it('resolves once the target stops mutating', async () => {
    const started = Date.now();
    const pending = waitForQuiet(document.body, { quietMs: 40 });
    await tick(20);
    document.body.appendChild(document.createElement('div')); // restarts the quiet timer
    await pending;
    expect(Date.now() - started).toBeGreaterThanOrEqual(55);
  });

  it('gives up at the hard timeout and warns', async () => {
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => {});
    const pending = waitForQuiet(document.body, { quietMs: 30, hardTimeoutMs: 60, label: 'busy' });
    const keepBusy = setInterval(() => document.body.appendChild(document.createElement('i')), 10);
    await pending;
    clearInterval(keepBusy);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('busy'));
  });
});

describe('findTextNode', () => {
  beforeEach(() => {
    document.body.innerHTML = '<ul><li><b>icon</b><span>  Newest </span></li></ul>';
  });

  it('finds a nested text node, ignoring surrounding whitespace', () => {
    const node = findTextNode(document.body, 'Newest');
    expect(node?.data).toBe('  Newest ');
    expect(node?.parentElement?.tagName).toBe('SPAN');
  });

  it('returns the first match', () => {
    document.body.innerHTML = '<i>a</i><b>a</b>';
    expect(findTextNode(document.body, 'a')?.parentElement?.tagName).toBe('I');
  });

  it.each(['Oldest', 'New', 'newest'])('returns undefined for %s', (text) => {
    expect(findTextNode(document.body, text)).toBeUndefined();
  });

  it('returns undefined for an empty root', () => {
    expect(findTextNode(document.createElement('div'), 'Newest')).toBeUndefined();
  });
});
