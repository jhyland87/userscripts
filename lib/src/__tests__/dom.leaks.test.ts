import v8 from 'node:v8';
import vm from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onElement, waitForElem } from '../dom';
import { configureLog } from '../log';

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

// --- Observer lifecycle -----------------------------------------------------
// Wrap MutationObserver so we can count observers that are still connected.
// A connected observer is kept alive by the document, so one left behind is a leak.

const RealMutationObserver = MutationObserver;
const live = new Set<MutationObserver>();

class TrackedMutationObserver extends RealMutationObserver {
  override observe(...args: Parameters<MutationObserver['observe']>): void {
    live.add(this);
    super.observe(...args);
  }

  override disconnect(): void {
    live.delete(this);
    super.disconnect();
  }
}

// --- Garbage collection -----------------------------------------------------

v8.setFlagsFromString('--expose-gc');
const gc: () => void = vm.runInNewContext('gc');

/** Force GC until `ref` is cleared, or give up after a few rounds. */
const isCollected = async (ref: WeakRef<object>): Promise<boolean> => {
  for (let round = 0; round < 10 && ref.deref() !== undefined; round++) {
    await tick(5); // WeakRef targets stay alive until the end of the current job
    gc();
  }
  return ref.deref() === undefined;
};

beforeEach(() => {
  // onElement debug-logs every match; printing hundreds of elements is slow enough to time out.
  configureLog({ isDebugEnabled: () => false });
  live.clear();
  vi.stubGlobal('MutationObserver', TrackedMutationObserver);
  document.body.innerHTML = '';
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('onElement: observers', () => {
  it('uses a single observer however many elements match', async () => {
    document.body.innerHTML = '<i class="x"></i>'.repeat(200);
    const stop = onElement('.x', () => {});
    await tick();
    for (let i = 0; i < 200; i++) {
      document.body.insertAdjacentHTML('beforeend', '<i class="x"></i>');
    }
    await tick();
    expect(live.size).toBe(1);
    stop();
  });

  it('disconnects its observer when stopped', async () => {
    const stop = onElement('.x', () => {});
    await tick();
    expect(live.size).toBe(1);
    stop();
    expect(live.size).toBe(0);
  });

  it('is safe to stop more than once', async () => {
    const stop = onElement('.x', () => {});
    await tick();
    stop();
    expect(() => stop()).not.toThrow();
    expect(live.size).toBe(0);
  });

  it('never creates an observer when stopped straight away', async () => {
    const stop = onElement('.x', () => {});
    stop();
    await tick();
    expect(live.size).toBe(0);
  });

  it('disconnects after the first match when not persistent', async () => {
    document.body.innerHTML = '<i class="x"></i>';
    onElement('.x', () => {}, { persistent: false });
    await tick();
    expect(live.size).toBe(0);
  });

  it('disconnects after a later first match when not persistent', async () => {
    onElement('.x', () => {}, { persistent: false });
    await tick();
    expect(live.size).toBe(1);
    document.body.insertAdjacentHTML('beforeend', '<i class="x"></i>');
    await tick();
    expect(live.size).toBe(0);
  });

  it('leaves nothing behind after many start/stop cycles', async () => {
    for (let i = 0; i < 100; i++) {
      const stop = onElement(`.x${i}`, () => {});
      if (i % 2 === 0) await tick();
      stop();
    }
    await tick();
    expect(live.size).toBe(0);
  });

  it('leaves nothing behind when stopped before <body> exists', async () => {
    const realBody = Object.getOwnPropertyDescriptor(Document.prototype, 'body');
    Object.defineProperty(document, 'body', { get: () => null, configurable: true });
    try {
      const stop = onElement('.x', () => {});
      await tick();
      expect(live.size).toBe(1); // the one-shot "wait for body" observer
      stop();
    } finally {
      Reflect.deleteProperty(document, 'body');
      expect(Object.getOwnPropertyDescriptor(Document.prototype, 'body')).toEqual(realBody);
    }
    // Body "appears": the wait-for-body observer fires, disconnects, and must
    // not go on to start a new watcher because we already stopped.
    document.documentElement.append(document.createElement('div'));
    await tick();
    expect(live.size).toBe(0);
  });
});

describe('onElement: abort signal', () => {
  it('stops and disconnects when the signal aborts', async () => {
    const controller = new AbortController();
    const callback = vi.fn();
    onElement('.x', callback, { signal: controller.signal });
    await tick();
    expect(live.size).toBe(1);
    controller.abort();
    expect(live.size).toBe(0);
    document.body.innerHTML = '<i class="x"></i>';
    await tick();
    expect(callback).not.toHaveBeenCalled();
  });

  it('never starts when the signal is already aborted', async () => {
    const callback = vi.fn();
    document.body.innerHTML = '<i class="x"></i>';
    onElement('.x', callback, { signal: AbortSignal.abort() });
    await tick();
    expect(callback).not.toHaveBeenCalled();
    expect(live.size).toBe(0);
  });

  it('detaches from the signal when stopped, so the signal cannot retain the watcher', async () => {
    const controller = new AbortController();
    const remove = vi.spyOn(controller.signal, 'removeEventListener');
    const stop = onElement('.x', () => {}, { signal: controller.signal });
    await tick();
    stop();
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
  });

  it('releases the callback when a long-lived signal aborts', async () => {
    const controller = new AbortController(); // outlives the watcher on purpose
    const watch = async (): Promise<WeakRef<object>> => {
      const captured = { big: new Array(1000).fill('x') };
      onElement('.x', () => captured.big.length, { signal: controller.signal });
      await tick();
      controller.abort();
      return new WeakRef(captured);
    };
    expect(await isCollected(await watch())).toBe(true);
  });

  it('releases the callback when stopped even though the signal is still alive', async () => {
    const controller = new AbortController();
    const watch = async (): Promise<WeakRef<object>> => {
      const captured = { big: new Array(1000).fill('x') };
      const stop = onElement('.x', () => captured.big.length, { signal: controller.signal });
      await tick();
      stop();
      return new WeakRef(captured);
    };
    expect(await isCollected(await watch())).toBe(true);
    controller.abort();
  });
});

describe('onElement: memory', () => {
  /** Create, hand to the watcher, and remove elements without keeping references. */
  const churn = async (count: number): Promise<WeakRef<Element>[]> => {
    const refs: WeakRef<Element>[] = [];
    for (let i = 0; i < count; i++) {
      const el = document.createElement('div');
      el.className = 'popup';
      refs.push(new WeakRef(el));
      document.body.append(el);
      await tick();
    }
    return refs;
  };

  it('does not retain handled elements, even while still watching', async () => {
    const stop = onElement('.popup', (el) => el.remove());
    const refs = await churn(25);
    const results = await Promise.all(refs.map(isCollected));
    expect(results.every(Boolean)).toBe(true);
    expect(live.size).toBe(1); // still watching
    stop();
  });

  it('does not retain elements that were left in the page and then removed', async () => {
    const stop = onElement('.popup', () => {});
    const refs = await churn(10);
    document.body.innerHTML = '';
    const results = await Promise.all(refs.map(isCollected));
    expect(results.every(Boolean)).toBe(true);
    stop();
  });

  // The watcher is set up in a helper that has returned by the time we check,
  // so the test function's own scope can't be what keeps the callback alive.
  const watchAndStop = async (options?: { persistent?: boolean }): Promise<WeakRef<object>> => {
    const captured = { big: new Array(1000).fill('x') };
    document.body.innerHTML = '<i class="x"></i>';
    const stop = onElement('.x', () => captured.big.length, options);
    await tick();
    stop();
    return new WeakRef(captured);
  };

  it('releases the callback (and what it captured) once stopped', async () => {
    expect(await isCollected(await watchAndStop())).toBe(true);
  });

  it('releases the callback after a non-persistent match', async () => {
    expect(await isCollected(await watchAndStop({ persistent: false }))).toBe(true);
  });
});

describe('waitForElem: observers', () => {
  it('never creates an observer when the element already exists', async () => {
    document.body.innerHTML = '<div id="a"></div>';
    await waitForElem('#a');
    expect(live.size).toBe(0);
  });

  it('disconnects its observer once the element appears', async () => {
    const pending = waitForElem('#late');
    await tick();
    expect(live.size).toBe(1);
    document.body.insertAdjacentHTML('beforeend', '<div id="late"></div>');
    await pending;
    expect(live.size).toBe(0);
  });

  it('leaves nothing behind after many waits', async () => {
    const pending = Array.from({ length: 50 }, (_, i) => waitForElem(`#w${i}`));
    await tick();
    expect(live.size).toBe(50);
    document.body.innerHTML = Array.from({ length: 50 }, (_, i) => `<i id="w${i}"></i>`).join('');
    await Promise.all(pending);
    expect(live.size).toBe(0);
  });

  it('rejects and disconnects when the signal aborts', async () => {
    const controller = new AbortController();
    const pending = waitForElem('#never', { signal: controller.signal });
    const outcome = expect(pending).rejects.toThrow('stop waiting');
    await tick();
    expect(live.size).toBe(1);
    controller.abort(new Error('stop waiting'));
    await outcome;
    expect(live.size).toBe(0);
  });

  it('rejects and disconnects on timeout', async () => {
    const pending = waitForElem('#never', { signal: AbortSignal.timeout(20) });
    await expect(pending).rejects.toMatchObject({ name: 'TimeoutError' });
    expect(live.size).toBe(0);
  });

  it('never starts when the signal is already aborted', async () => {
    await expect(
      waitForElem('#a', { signal: AbortSignal.abort(new Error('nope')) }),
    ).rejects.toThrow('nope');
    expect(live.size).toBe(0);
  });

  it('removes its abort listener once the element is found', async () => {
    const controller = new AbortController();
    const remove = vi.spyOn(controller.signal, 'removeEventListener');
    const pending = waitForElem('#late', { signal: controller.signal });
    await tick();
    document.body.insertAdjacentHTML('beforeend', '<div id="late"></div>');
    await pending;
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
    controller.abort(); // after settling: must be a harmless no-op
    await tick();
    expect(live.size).toBe(0);
  });
});

describe('waitForElem: memory', () => {
  // Awaits inside a helper so no reference to the settled promise (which holds
  // its resolved element) outlives the call.
  const waitAndWatch = async (): Promise<WeakRef<Element>> => {
    const pending = waitForElem('#late');
    await tick();
    const el = document.createElement('div');
    el.id = 'late';
    const ref = new WeakRef(el);
    document.body.append(el);
    await pending;
    return ref;
  };

  it('does not retain the element after the promise settles', async () => {
    const ref = await waitAndWatch();
    document.body.innerHTML = '';
    expect(await isCollected(ref)).toBe(true);
  });
});
