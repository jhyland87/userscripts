import { log } from './log';

/** Options for {@link onElement} and the `*WhenFound` helpers. */
export interface OnElementOptions {
  /**
   * Keep watching for elements added later (default `true`). When `false`,
   * stop after the first matching element.
   */
  readonly persistent?: boolean;
  /** Log each match at debug level (default `true`). */
  readonly verbose?: boolean;
  /** Stop watching when this signal aborts. An already-aborted signal never starts. */
  readonly signal?: AbortSignal;
}

/** Options for {@link waitForElem}: the {@link OnElementOptions}, minus `persistent`. */
export type WaitForElemOptions = Omit<OnElementOptions, 'persistent'>;

/** Options for {@link waitForQuiet}. */
export interface WaitForQuietOptions {
  /** How long the target must stay unchanged to count as quiet. */
  readonly quietMs?: number;
  /** Give up waiting after this long and resolve anyway. */
  readonly hardTimeoutMs?: number;
  /** Name used in the timeout warning. */
  readonly label?: string;
}

/**
 * Resolve once `document.body` exists. At document-start the body can still be
 * `null`, which would make `MutationObserver.observe(document.body)` throw.
 *
 * @returns The document body.
 * @example
 * ```typescript
 * const body = await whenBody();
 * ```
 * @category Utilities
 * @group DOM
 * @source
 */
export function whenBody(): Promise<HTMLElement> {
  return new Promise((resolve) => {
    if (document.body) {
      resolve(document.body);
      return;
    }
    const observer = new MutationObserver(() => {
      if (!document.body) return;
      observer.disconnect();
      resolve(document.body);
    });
    observer.observe(document.documentElement, { childList: true });
  });
}

/**
 * Wait for an element matching `selector` to exist, then resolve with it. Safe
 * to call at document-start. Waits indefinitely unless a `signal` is given.
 *
 * @param selector - CSS selector to wait for.
 * @param options - See {@link WaitForElemOptions}. `verbose` defaults to `false` here.
 * @returns The first matching element.
 * @throws The signal's `reason` if it aborts before the element appears.
 * @example
 * ```typescript
 * const button = await waitForElem<HTMLButtonElement>('#accept');
 * const el = await waitForElem('.late', { signal: AbortSignal.timeout(5000) }); // rejects after 5s
 * ```
 * @category Utilities
 * @group DOM
 * @source
 */
export function waitForElem<T extends Element = HTMLElement>(
  selector: string,
  options: WaitForElemOptions = {},
): Promise<T> {
  const { signal } = options;
  return new Promise<T>((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }

    const onAbort = (): void => reject(signal?.reason);
    signal?.addEventListener('abort', onAbort, { once: true });
    onElement<T>(
      selector,
      (element) => {
        signal?.removeEventListener('abort', onAbort);
        resolve(element);
      },
      { verbose: false, ...options, persistent: false },
    );
  });
}

/**
 * Remove every element matching any of `selectors`.
 *
 * @param selectors - One selector, or several (joined with `,`).
 * @param ctx - Where to search; defaults to the document.
 * @returns How many elements were removed.
 * @example
 * ```typescript
 * removeElements(['.paywall', '#modal']); // 2
 * ```
 * @category Utilities
 * @group DOM
 * @source
 */
export function removeElements(
  selectors: string | readonly string[],
  ctx: ParentNode = document,
): number {
  const list = typeof selectors === 'string' ? selectors : selectors.join(', ');
  let removed = 0;
  for (const el of ctx.querySelectorAll(list)) {
    log.debug('removing element', el);
    el.remove();
    removed += 1;
  }
  return removed;
}

/**
 * Repeatedly remove matching elements, for sites that keep re-adding overlays.
 *
 * @param selectors - Selector(s) to remove on every tick.
 * @param ms - Tick interval in milliseconds.
 * @param onTick - Extra work to run after each removal pass.
 * @returns The interval id, for `clearInterval`.
 * @example
 * ```typescript
 * removeOnInterval('.overlay', 500, () => document.body.style.setProperty('overflow', 'auto'));
 * ```
 * @category Utilities
 * @group DOM
 * @source
 */
export function removeOnInterval(
  selectors: string | readonly string[],
  ms: number,
  onTick?: () => void,
): ReturnType<typeof setInterval> {
  return setInterval(() => {
    removeElements(selectors);
    onTick?.();
  }, ms);
}

/**
 * Run `callback` for every element matching `selector`: those already in the
 * page and, by default, any added later (so overlays that get re-created are
 * handled again). Each element is handled once. `selector` can be a
 * comma-separated list. Safe to call at document-start.
 *
 * @param selector - CSS selector (or comma-separated selectors) to watch for.
 * @param callback - Called with each matching element. Errors are logged, not thrown.
 * @param options - See {@link OnElementOptions}.
 * @returns A function that stops watching (the `signal`, if given, does the same).
 * @example
 * ```typescript
 * const stop = onElement<HTMLButtonElement>('#accept', (button) => button.click());
 * onElement('.popup', (el) => el.remove(), { persistent: false }); // first match only
 * ```
 * @category Utilities
 * @group DOM
 * @source
 */
export function onElement<T extends Element = HTMLElement>(
  selector: string,
  callback: (element: T) => void,
  { persistent = true, verbose = true, signal }: OnElementOptions = {},
): () => void {
  const handled = new WeakSet<Element>();
  let observer: MutationObserver | undefined;
  let stopped = false;

  const stop = (): void => {
    stopped = true;
    observer?.disconnect();
    // The signal would otherwise keep this watcher (and the callback) alive.
    signal?.removeEventListener('abort', stop);
  };

  if (signal?.aborted) return stop;
  signal?.addEventListener('abort', stop, { once: true });

  const scan = (): void => {
    for (const element of document.querySelectorAll<T>(selector)) {
      if (handled.has(element)) continue;
      handled.add(element);
      if (verbose) log.debug(`onElement matched ${selector}:`, element);
      try {
        callback(element);
      } catch (e) {
        log.error(`onElement callback failed for ${selector}:`, e);
      }
      if (!persistent) {
        stop();
        return;
      }
    }
  };

  const start = async (): Promise<void> => {
    await whenBody();
    if (stopped) return;
    scan();
    if (stopped) return;
    observer = new MutationObserver(scan);
    observer.observe(document.body, { childList: true, subtree: true });
  };
  void start();

  return stop;
}

/**
 * Remove every element matching `selector` whenever it appears.
 *
 * @param selector - CSS selector (or comma-separated selectors).
 * @param options - See {@link OnElementOptions}.
 * @returns A function that stops watching.
 * @example
 * ```typescript
 * removeWhenFound('div.fc-ab-dialog.fc-dialog, .fc-dialog-container, .modal-container--open');
 * ```
 * @category Utilities
 * @group DOM
 * @source
 */
export function removeWhenFound(selector: string, options?: OnElementOptions): () => void {
  return onElement(selector, (element) => element.remove(), options);
}

/**
 * Set an inline style property on every element matching `selector` whenever it appears.
 *
 * @param selector - CSS selector (or comma-separated selectors).
 * @param prop - CSS property name.
 * @param value - CSS value.
 * @param priority - Pass `'important'` for `!important`.
 * @param options - See {@link OnElementOptions}.
 * @returns A function that stops watching.
 * @example
 * ```typescript
 * styleWhenFound('.root-modal-container-open, #top', 'overflow', 'scroll');
 * ```
 * @category Utilities
 * @group DOM
 * @source
 */
export function styleWhenFound(
  selector: string,
  prop: string,
  value: string,
  priority = '',
  options?: OnElementOptions,
): () => void {
  return onElement<HTMLElement>(
    selector,
    (element) => element.style.setProperty(prop, value, priority),
    options,
  );
}

/**
 * Remove a class from every element matching `selector` whenever it appears.
 *
 * @param selector - CSS selector (or comma-separated selectors).
 * @param className - Class to remove.
 * @param options - See {@link OnElementOptions}.
 * @returns A function that stops watching.
 * @example
 * ```typescript
 * removeClassWhenFound('.modal-backdrop', 'show');
 * ```
 * @category Utilities
 * @group DOM
 * @source
 */
export function removeClassWhenFound(
  selector: string,
  className: string,
  options?: OnElementOptions,
): () => void {
  return onElement(selector, (element) => element.classList.remove(className), options);
}

/**
 * Run `fn` once the document is fully loaded (immediately if it already is).
 *
 * @param fn - Callback to run on load.
 * @example
 * ```typescript
 * onLoad(() => init());
 * ```
 * @category Utilities
 * @group DOM
 * @source
 */
export function onLoad(fn: () => void): void {
  if (document.readyState === 'complete') {
    fn();
    return;
  }
  window.addEventListener('load', fn, { once: true });
}

/**
 * Resolve once `target` has stopped mutating for `quietMs` — a practical proxy
 * for "React/SPA finished hydrating". Resolves anyway after `hardTimeoutMs`.
 *
 * @param target - Node to watch (children, subtree and attributes).
 * @param options - See {@link WaitForQuietOptions}.
 * @returns Resolves when the target is quiet or the hard timeout hits.
 * @example
 * ```typescript
 * await waitForQuiet(document.body, { label: 'nytimes' });
 * ```
 * @category Utilities
 * @group DOM
 * @source
 */
export function waitForQuiet(
  target: Node,
  { quietMs = 600, hardTimeoutMs = 8000, label = '' }: WaitForQuietOptions = {},
): Promise<void> {
  return new Promise((resolve) => {
    let quietTimer: ReturnType<typeof setTimeout> | undefined;
    let hardTimer: ReturnType<typeof setTimeout> | undefined;

    const done = (): void => {
      clearTimeout(quietTimer);
      clearTimeout(hardTimer);
      observer.disconnect();
      resolve();
    };

    const observer = new MutationObserver(() => {
      clearTimeout(quietTimer);
      quietTimer = setTimeout(done, quietMs);
    });

    observer.observe(target, { childList: true, subtree: true, attributes: true });
    quietTimer = setTimeout(done, quietMs);
    hardTimer = setTimeout(() => {
      log.warn(`${label || 'waitForQuiet'}: quiet wait hit hard timeout — proceeding anyway`);
      done();
    }, hardTimeoutMs);
  });
}

/**
 * Find the first text node under `root` whose trimmed text equals `text`.
 *
 * @param root - Where to search.
 * @param text - The exact text to look for, ignoring surrounding whitespace.
 * @returns The matching text node, or `undefined` when there is none.
 * @example
 * ```typescript
 * // <li><span> Newest </span></li>
 * findTextNode(item, 'Newest')?.nodeValue; // ' Newest '
 * findTextNode(item, 'Oldest'); // undefined
 * ```
 * @category Utilities
 * @group DOM
 * @source
 */
export function findTextNode(root: Node, text: string): Text | undefined {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof Text && node.data.trim() === text) return node;
  }
  return undefined;
}
