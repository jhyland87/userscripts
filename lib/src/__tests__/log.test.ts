import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configureLog, createLogger, log, writeToGm } from '../log';

const capture = () => {
  const write = vi.fn<(message: string) => void>();
  return {
    logger: createLogger({ sink: 'gm', write }),
    write,
    last: (): string => write.mock.lastCall?.[0] ?? '',
  };
};

describe('createLogger formatting', () => {
  it('log() is the plain level: just the message', () => {
    const { logger, last } = capture();
    logger('hello', 1);
    expect(last()).toBe('hello 1');
  });

  it.each([
    ['debug', '🔵 DEBUG'],
    ['info', '🟢 INFO'],
    ['warn', '🟡 WARN'],
    ['error', '🔴 ERROR'],
  ] as const)('%s() adds the %s marker', (level, marker) => {
    const { logger, last } = capture();
    logger[level]('the message');
    expect(last()).toBe(`${marker} the message`);
  });

  it('uses a different marker for every level', () => {
    const { logger, last } = capture();
    const markers = (['debug', 'info', 'warn', 'error'] as const).map((level) => {
      logger[level]('x');
      return last();
    });
    expect(new Set(markers).size).toBe(4);
  });

  it('writes one string per call', () => {
    const { logger, write } = capture();
    logger.warn('a', { b: 1 }, [2]);
    expect(write).toHaveBeenCalledOnce();
    expect(write.mock.lastCall).toHaveLength(1);
    expect(typeof write.mock.lastCall?.[0]).toBe('string');
  });

  it('stringifies extra values: objects as JSON, errors, nodes and functions as text', () => {
    const { logger, last } = capture();
    logger.error(
      'failed',
      { id: 1, list: [1, 2] },
      new Error('boom'),
      document.body,
      () => 1,
      null,
      undefined,
      5,
    );
    expect(last()).toBe(
      '🔴 ERROR failed {"id":1,"list":[1,2]} Error: boom <body> [Function] null undefined 5',
    );
  });

  it('copes with cycles and cuts very long values', () => {
    const { logger, last } = capture();
    const cyclic: Record<string, unknown> = { a: 1 };
    cyclic.self = cyclic;
    logger(cyclic);
    expect(last()).toContain('[Circular]');
    logger({ text: 'x'.repeat(5000) });
    expect(last().length).toBeLessThan(2100);
    expect(last().endsWith('…')).toBe(true);
  });

  it('does not treat % in a message specially', () => {
    const { logger, last } = capture();
    logger.warn('100% sure %s %c');
    expect(last()).toBe('🟡 WARN 100% sure %s %c');
  });

  it('prints table data as indented JSON, and survives cycles', () => {
    const { logger, last } = capture();
    logger.table([{ a: 1 }]);
    expect(last()).toContain(JSON.stringify([{ a: 1 }], null, 2));
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(() => logger.table(cyclic)).not.toThrow();
  });
});

describe('withPrefix', () => {
  it('starts every line with the [prefix], on every method', () => {
    const { logger, last } = capture();
    const scoped = logger.withPrefix('nytimes');
    scoped('hi');
    expect(last()).toBe('[nytimes] hi');
    scoped.warn('careful', 1);
    expect(last()).toBe('[nytimes] 🟡 WARN careful 1');
    scoped.error('bad');
    expect(last()).toBe('[nytimes] 🔴 ERROR bad');
    scoped.table([1]);
    expect(last()).toContain('[nytimes]');
  });

  it('leaves the original logger unprefixed', () => {
    const { logger, last } = capture();
    logger.withPrefix('a');
    logger('plain');
    expect(last()).toBe('plain');
  });

  it('chains, in order', () => {
    const { logger, last } = capture();
    logger.withPrefix('a').withPrefix('b')('x');
    expect(last()).toBe('[a] [b] x');
  });
});

describe('writeToGm', () => {
  beforeEach(() => configureLog({ sink: 'gm' }));
  afterEach(() => {
    configureLog({});
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('calls GM_log with exactly one string', () => {
    const gm = vi.fn();
    vi.stubGlobal('GM_log', gm);
    writeToGm('hello');
    expect(gm).toHaveBeenCalledOnce();
    expect(gm.mock.lastCall).toEqual(['hello']);
  });

  it('never throws, even if GM_log itself does', () => {
    vi.stubGlobal('GM_log', () => {
      throw new Error('manager failure');
    });
    expect(() => writeToGm('x')).not.toThrow();
    expect(() => log.error('y', document.body)).not.toThrow();
  });

  it('drops output, and never touches console, when GM_log is missing', () => {
    const spies = (['log', 'warn', 'error', 'debug', 'info'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    expect(() => writeToGm('x')).not.toThrow();
    log.warn('also nothing');
    spies.forEach((spy) => expect(spy).not.toHaveBeenCalled());
  });

  it('the shared log goes through GM_log as a single string, not console', () => {
    const gm = vi.fn();
    vi.stubGlobal('GM_log', gm);
    const consoleLog = vi.spyOn(console, 'log').mockImplementation(() => {});
    const el = document.createElement('main');
    el.id = 'site-content';
    log.error('bad', el, () => 1);
    expect(gm).toHaveBeenCalledOnce();
    expect(gm.mock.lastCall).toEqual(['🔴 ERROR bad <main#site-content> [Function]']);
    expect(consoleLog).not.toHaveBeenCalled();
  });
});

describe('console sink', () => {
  afterEach(() => vi.restoreAllMocks());

  it('prefixes a leading string inline and keeps objects as objects', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const detail = { a: 1 };
    createLogger({ scopes: ['Script'] }).warn('slow', detail);
    expect(spy).toHaveBeenCalledWith('[Script] slow', detail);
  });

  it('routes debug to console.log and honors the debug gate', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    let on = false;
    const logger = createLogger({ scopes: ['S'], isDebugEnabled: () => on });
    logger.debug('hidden');
    expect(spy).not.toHaveBeenCalled();
    on = true;
    logger.debug('shown');
    expect(spy).toHaveBeenCalledWith('[S] debug shown');
  });

  it('child loggers made before configureLog follow the later configuration', () => {
    const child = log.withPrefix('site');
    const write = vi.fn();
    configureLog({ sink: 'gm', write });
    child.warn('late');
    expect(write).toHaveBeenCalledWith('[site] 🟡 WARN late');
    configureLog({});
  });
});
