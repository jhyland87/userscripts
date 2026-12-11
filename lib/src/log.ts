/**
 * Prefixed logger shared by every userscript and by the lib itself.
 *
 * Two sinks: `console` (objects stay inspectable in DevTools) and `gm`, which
 * writes one string per call through `GM_log` so a page that hijacks `console`
 * never sees it. Call {@link configureLog} once at startup to pick the script's
 * prefix, sink and debug gate; lib modules log through the same {@link log}.
 * @module
 */
import { toCloneable } from './cloneable';

/** Provided by the userscript manager when `@grant GM_log` is set. Takes one string. */
declare const GM_log: ((message: string) => void) | undefined;

/** Longest text kept for a single non-string value in `gm` mode. */
const MAX_VALUE_LENGTH = 2000;

/** Log levels, in increasing severity. `log` is the plain level. */
export type LogLevel = 'debug' | 'log' | 'info' | 'warn' | 'error';

/** Where finished log lines go. */
export type LogSink = 'console' | 'gm';

/** Callable logger (`logger(...)` is the plain level) with level methods attached. */
export interface Logger {
  (...args: unknown[]): void;
  debug(...args: unknown[]): void;
  log(...args: unknown[]): void;
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
  table(data: unknown): void;
  /** A child logger whose lines also carry `[prefix]` after the existing ones. */
  withPrefix(prefix: string): Logger;
}

/** Options for {@link createLogger} and {@link configureLog}. */
export interface LoggerOptions {
  /** Prefixes printed as `[a] [b]` at the start of every line. */
  readonly scopes?: readonly string[];
  /** Output target (default `console`). */
  readonly sink?: LogSink;
  /** Gate for the `debug` level; when it returns `false`, debug lines are dropped. */
  readonly isDebugEnabled?: () => boolean;
  /** Receives each finished line in `gm` mode (default: `GM_log`). Mainly for tests. */
  readonly write?: (line: string) => void;
}

const LEVEL_MARKERS: Readonly<Record<Exclude<LogLevel, 'log'>, string>> = {
  debug: '🔵 DEBUG',
  info: '🟢 INFO',
  warn: '🟡 WARN',
  error: '🔴 ERROR',
};

/**
 * Text for one log argument: strings as-is, everything else as compact JSON.
 * @param value - Any log argument.
 * @returns The text form, capped at `MAX_VALUE_LENGTH`.
 */
function stringify(value: unknown): string {
  const safe = toCloneable(value);
  if (typeof safe === 'string') return safe;
  let text: string;
  try {
    text = JSON.stringify(safe) ?? String(safe);
  } catch {
    text = String(safe);
  }
  return text.length > MAX_VALUE_LENGTH ? `${text.slice(0, MAX_VALUE_LENGTH)}…` : text;
}

/**
 * Send one finished line to `GM_log`. Dropped when the manager has none; never throws.
 * @category Utilities
 * @group Logging
 * @param message - The finished line.
 * @returns Nothing.
 * @example
 * ```typescript
 * writeToGm('hello'); // GM_log('hello')
 * ```
 * @source
 */
export function writeToGm(message: string): void {
  if (typeof GM_log !== 'function') return;
  try {
    GM_log(message);
  } catch {
    // A failing log line must never break the page fix that wrote it.
  }
}

/**
 * Write one call to the console, prefixing a leading string inline so format
 * specifiers still line up.
 * @param level - The level to write at.
 * @param prefix - The joined `[scope]` prefix, possibly empty.
 * @param args - The call's arguments.
 */
function writeToConsole(level: LogLevel, prefix: string, args: readonly unknown[]): void {
  // `debug` goes to console.log so it shows without the console's "Verbose" level.
  const method = level === 'debug' ? 'log' : level;
  const [first, ...rest] = args;
  if (!prefix) {
    console[method](...args);
    return;
  }
  const label = level === 'debug' ? `${prefix} debug` : prefix;
  if (typeof first === 'string') {
    console[method](`${label} ${first}`, ...rest);
    return;
  }
  console[method](label, ...args);
}

/**
 * Build a logger.
 * @category Utilities
 * @group Logging
 * @param options - Scopes, sink and debug gate; see {@link LoggerOptions}.
 * @returns The logger.
 * @example
 * ```typescript
 * const logger = createLogger({ scopes: ['nytimes'], sink: 'gm' });
 * logger.warn('slow', { ms: 900 }); // GM_log('[nytimes] 🟡 WARN slow {"ms":900}')
 * ```
 * @source
 */
export function createLogger(options: LoggerOptions = {}): Logger {
  const { scopes = [], sink = 'console', isDebugEnabled, write = writeToGm } = options;
  const prefix = scopes.map((scope) => `[${scope}]`).join(' ');

  const emit =
    (level: LogLevel) =>
    (...args: unknown[]): void => {
      if (level === 'debug' && isDebugEnabled && !isDebugEnabled()) return;
      if (sink === 'console') {
        writeToConsole(level, prefix, args);
        return;
      }
      const parts = prefix ? [prefix] : [];
      if (level !== 'log') parts.push(LEVEL_MARKERS[level]);
      parts.push(...args.map(stringify));
      write(parts.join(' '));
    };

  return Object.assign(emit('log'), {
    debug: emit('debug'),
    log: emit('log'),
    info: emit('info'),
    warn: emit('warn'),
    error: emit('error'),
    table: (data: unknown): void => {
      if (sink === 'console') {
        console.table(data);
        return;
      }
      let text: string;
      try {
        text = JSON.stringify(toCloneable(data), null, 2) ?? String(data);
      } catch {
        text = String(data);
      }
      emit('log')(text);
    },
    withPrefix: (child: string): Logger => createLogger({ ...options, scopes: [...scopes, child] }),
  });
}

/** The logger every call to {@link log} is forwarded to. */
const state = { current: createLogger() };

/**
 * Replace the shared logger's options. Call once at the top of a script's `main.ts`.
 * @category Utilities
 * @group Logging
 * @param options - See {@link LoggerOptions}.
 * @returns Nothing.
 * @example
 * ```typescript
 * configureLog({ scopes: ['Amazon Wishlist Search'], isDebugEnabled: () => debug.get() });
 * log.debug('popover opened'); // only printed while the debug flag is on
 * ```
 * @source
 */
export function configureLog(options: LoggerOptions): void {
  state.current = createLogger(options);
}

/**
 * The shared logger. Forwards to whatever {@link configureLog} last set up.
 * @category Utilities
 * @group Logging
 * @example
 * ```typescript
 * log('hello');                    // "hello"
 * log.error('bad', new Error('x')); // "bad Error: x"
 * log.withPrefix('nytimes').warn('slow'); // "[nytimes] slow"
 * ```
 * @source
 */
export const log: Logger = forwardTo(() => state.current);

/**
 * A logger that resolves its target on every call, so child loggers made at
 * import time (before {@link configureLog} runs) still pick up the final options.
 * @param target - Returns the logger to forward to.
 * @returns The forwarding logger.
 */
function forwardTo(target: () => Logger): Logger {
  return Object.assign((...args: unknown[]): void => target()(...args), {
    debug: (...args: unknown[]): void => target().debug(...args),
    log: (...args: unknown[]): void => target().log(...args),
    info: (...args: unknown[]): void => target().info(...args),
    warn: (...args: unknown[]): void => target().warn(...args),
    error: (...args: unknown[]): void => target().error(...args),
    table: (data: unknown): void => target().table(data),
    withPrefix: (prefix: string): Logger => forwardTo(() => target().withPrefix(prefix)),
  });
}
