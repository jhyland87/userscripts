/**
 * Wraps the page's WebRTC APIs so every peer connection, session description,
 * ICE candidate and data-channel message is logged. The page still gets the
 * real objects and results; hooks only observe.
 * @module
 */
import {
  getPath,
  getProp,
  isFunction,
  isObjectLike,
  isString,
  type UnknownFn,
} from '@userscripts/lib/guards';
import { log, type Logger } from '@userscripts/lib/log';
import { describePayload } from './payload';
import { formatEndpoint, parseCandidate, summarizeSdp, type IceCandidateInfo } from './sdp';
import { createRecord, type ConnectionRecord } from './tracker';

/** Called after a hooked method returns, with its `this`, arguments and result. */
type CallObserver = (self: unknown, args: readonly unknown[], result: unknown) => void;

/** Marks a window whose WebRTC APIs are already wrapped. */
const INSTALLED = Symbol.for('webrtc-logger.installed');
/** Captures the file URL of a stack frame, before its `:line:column`. */
const FRAME_URL = /([^\s()@]+):\d+:\d+\)?$/;
const CONNECTED_STATES: ReadonlySet<string> = new Set(['connected', 'completed']);

const connections = new WeakMap<object, ConnectionRecord>();
const channels = new WeakMap<object, ConnectionRecord>();

/**
 * Run an observer without letting its failure reach the page.
 * @param action - The observer.
 */
function safely(action: () => void): void {
  try {
    action();
  } catch (error) {
    log.debug('hook failed', error);
  }
}

/**
 * The logger for one connection, prefixed `[pc#<id>]`.
 * @param record - The connection's record.
 * @returns The prefixed logger.
 */
function loggerFor(record: ConnectionRecord): Logger {
  return log.withPrefix(`pc#${record.id}`);
}

/**
 * The call stack of the page code that reached a hook: the current stack minus
 * its `Error` header and the leading frames from this script's own file.
 * @returns The stack text.
 */
function callerStack(): string {
  const frames = (new Error().stack ?? '').split('\n').filter((line) => FRAME_URL.test(line));
  const ownFile = FRAME_URL.exec(frames[0] ?? '')?.[1];
  const firstForeign = frames.findIndex((line) => FRAME_URL.exec(line)?.[1] !== ownFile);
  return frames.slice(Math.max(firstForeign, 0)).join('\n');
}

/**
 * Whether a value looks like an `RTCPeerConnection` (duck-typed, so it also
 * matches connections made in another frame).
 * @param value - Any value.
 * @returns `true` for a peer connection.
 */
function isPeerConnection(value: unknown): value is RTCPeerConnection {
  return isFunction(getProp(value, 'createDataChannel')) && isEventTarget(value);
}

/**
 * Whether a value looks like an `RTCDataChannel`.
 * @param value - Any value.
 * @returns `true` for a data channel.
 */
function isDataChannel(value: unknown): value is RTCDataChannel {
  return (
    isString(getProp(value, 'label')) && isFunction(getProp(value, 'send')) && isEventTarget(value)
  );
}

/**
 * Whether a value can take event listeners.
 * @param value - Any value.
 * @returns `true` when it has `addEventListener`.
 */
function isEventTarget(value: unknown): boolean {
  return isFunction(getProp(value, 'addEventListener'));
}

/**
 * Record remote endpoints and warn about each one not seen before.
 * @param record - The connection's record.
 * @param candidates - Candidates naming the remote side.
 * @param source - Where they came from, for the log line.
 */
function noteRemoteEndpoints(
  record: ConnectionRecord,
  candidates: readonly IceCandidateInfo[],
  source: string,
): void {
  for (const candidate of candidates) {
    const endpoint = formatEndpoint(candidate);
    if (record.remoteEndpoints.has(endpoint)) continue;
    record.remoteEndpoints.add(endpoint);
    loggerFor(record).warn(`remote endpoint ${endpoint} (from ${source})`);
  }
}

/**
 * Log a session description and, for the remote one, the endpoints it names.
 * @param record - The connection's record.
 * @param side - Whose description it is.
 * @param description - The description object passed to or read from the connection.
 */
function logDescription(
  record: ConnectionRecord,
  side: 'local' | 'remote',
  description: unknown,
): void {
  const sdp = getProp(description, 'sdp');
  if (!isString(sdp)) return;
  const summary = summarizeSdp(sdp);
  const type = getProp(description, 'type');
  loggerFor(record).info(`${side} description (${isString(type) ? type : 'implicit'})`, {
    ...summary,
    sdp,
  });
  if (side === 'remote') noteRemoteEndpoints(record, summary.candidates, 'remote SDP');
}

/**
 * Ask the browser which candidate pair it actually connected with and log the
 * remote end. This is the ground truth, whatever the SDP claimed.
 * @param connection - The connection.
 * @param record - The connection's record.
 */
async function reportSelectedPair(
  connection: RTCPeerConnection,
  record: ConnectionRecord,
): Promise<void> {
  if (record.connectedTo !== undefined) return;
  try {
    const stats: unknown[] = [];
    const report = await connection.getStats();
    report.forEach((stat: unknown) => stats.push(stat));
    const pair = stats.find(
      (stat) =>
        getProp(stat, 'type') === 'candidate-pair' &&
        getProp(stat, 'state') === 'succeeded' &&
        getProp(stat, 'nominated') === true,
    );
    const remoteId = getProp(pair, 'remoteCandidateId');
    const remote = stats.find((stat) => getProp(stat, 'id') === remoteId);
    const address = getProp(remote, 'address') ?? getProp(remote, 'ip');
    if (!isString(address) || record.connectedTo !== undefined) return;
    record.connectedTo = formatEndpoint({
      // Chrome blanks the address of mDNS-hidden local candidates.
      address: address === '' ? 'mdns-hidden-local-address' : address,
      port: Number(getProp(remote, 'port')),
      protocol: String(getProp(remote, 'protocol')),
      type: String(getProp(remote, 'candidateType')),
    });
    loggerFor(record).warn(`connected to ${record.connectedTo}`);
  } catch (error) {
    log.debug('getStats failed', error);
  }
}

/**
 * Log a data channel and everything it receives.
 * @param channel - The channel.
 * @param record - The owning connection's record.
 * @param origin - Whether the page (`local`) or the peer (`remote`) opened it.
 */
function watchChannel(
  channel: RTCDataChannel,
  record: ConnectionRecord,
  origin: 'local' | 'remote',
): void {
  if (channels.has(channel)) return;
  channels.set(channel, record);
  record.channels.push(channel.label);
  const logger = loggerFor(record);
  const name = `data channel "${channel.label}"`;
  logger.warn(`${name} created (${origin})`, {
    protocol: channel.protocol,
    ordered: channel.ordered,
    negotiated: channel.negotiated,
  });
  channel.addEventListener('open', () => {
    logger.log(`${name} open`);
  });
  channel.addEventListener('close', () => {
    logger.log(`${name} closed`);
  });
  channel.addEventListener('message', (event) => {
    safely(() => {
      const payload = describePayload(event.data);
      record.bytesReceived += payload.bytes;
      logger.log(`⬇ ${name} received ${payload.bytes} bytes (${payload.kind})`, payload.preview);
    });
  });
}

/**
 * Log one outgoing data-channel message.
 * @param channel - The channel `send` was called on.
 * @param data - What was sent.
 */
function logSend(channel: unknown, data: unknown): void {
  const record = isObjectLike(channel) ? channels.get(channel) : undefined;
  const payload = describePayload(data);
  if (record) record.bytesSent += payload.bytes;
  const logger = record ? loggerFor(record) : log;
  const label = String(getProp(channel, 'label'));
  logger.warn(
    `⬆ data channel "${label}" sent ${payload.bytes} bytes (${payload.kind})`,
    payload.preview,
  );
}

/**
 * Start logging a connection the first time it is seen: on construction, or on
 * its first hooked call if it was made before the hooks were installed.
 * @param connection - The connection.
 * @param configuration - The constructor's configuration argument, when known.
 * @returns The connection's record.
 */
function track(connection: RTCPeerConnection, configuration?: unknown): ConnectionRecord {
  const existing = connections.get(connection);
  if (existing) return existing;

  const record = createRecord(location.href, callerStack());
  connections.set(connection, record);
  const logger = loggerFor(record);
  logger.warn('RTCPeerConnection created', {
    page: record.pageUrl,
    configuration,
    stack: record.createdBy,
  });

  const onStateChange = (): void => {
    const iceState = connection.iceConnectionState;
    const state = connection.connectionState ?? iceState;
    if (state === record.state) return;
    record.state = state;
    logger.log(`state: ${state} (ice: ${iceState})`);
    if (CONNECTED_STATES.has(state) || CONNECTED_STATES.has(iceState)) {
      void reportSelectedPair(connection, record);
    }
  };
  connection.addEventListener('connectionstatechange', onStateChange);
  connection.addEventListener('iceconnectionstatechange', onStateChange);
  connection.addEventListener('icecandidate', (event) => {
    if (event.candidate) logger.log('local ICE candidate', event.candidate.candidate);
  });
  connection.addEventListener('datachannel', (event) => {
    safely(() => {
      watchChannel(event.channel, record, 'remote');
    });
  });
  return record;
}

/**
 * Log the local description once `setLocalDescription` has settled.
 * @param connection - The connection.
 * @param pending - The promise `setLocalDescription` returned.
 */
async function logLocalDescription(connection: RTCPeerConnection, pending: unknown): Promise<void> {
  try {
    await pending;
  } catch {
    // The page handles its own rejection; there is no description to log.
    return;
  }
  safely(() => {
    logDescription(track(connection), 'local', connection.localDescription);
  });
}

/**
 * Replace `owner[name]` with a proxy that calls the original, then the observer.
 * @param owner - The object holding the method, usually a prototype.
 * @param name - The method name.
 * @param observer - Called after each successful call.
 */
function hookMethod(owner: unknown, name: string, observer: CallObserver): void {
  const original = getProp(owner, name);
  if (!isObjectLike(owner) || !isFunction(original)) return;
  const handler: ProxyHandler<UnknownFn> = {
    apply: (target, self: unknown, args: unknown[]): unknown => {
      const result: unknown = Reflect.apply(target, self, args);
      safely(() => {
        observer(self, args, result);
      });
      return result;
    },
  };
  Reflect.set(owner, name, new Proxy(original, handler));
}

/**
 * Wrap the `RTCPeerConnection` constructor so new connections are tracked from
 * the start, with their configuration.
 * @param target - The window to patch.
 * @param original - Its `RTCPeerConnection`.
 */
function hookConstructor(target: object, original: UnknownFn): void {
  const handler: ProxyHandler<UnknownFn> = {
    construct: (ctor, args: unknown[], newTarget): object => {
      const connection: unknown = Reflect.construct(ctor, args, newTarget);
      safely(() => {
        if (isPeerConnection(connection)) track(connection, args[0]);
      });
      return isObjectLike(connection) ? connection : {};
    },
  };
  const wrapped = new Proxy(original, handler);
  const prototype = getProp(original, 'prototype');
  if (isObjectLike(prototype)) Reflect.set(prototype, 'constructor', wrapped);
  Reflect.set(target, 'RTCPeerConnection', wrapped);
  // Chrome's legacy alias is the same constructor.
  if (getProp(target, 'webkitRTCPeerConnection') === original) {
    Reflect.set(target, 'webkitRTCPeerConnection', wrapped);
  }
}

/**
 * Hook an iframe accessor so a same-origin child frame gets wrapped before the
 * page can borrow unwrapped WebRTC constructors from it.
 * @param target - The window to patch.
 * @param name - `contentWindow` or `contentDocument`.
 */
function hookFrameAccessor(target: object, name: 'contentWindow' | 'contentDocument'): void {
  const prototype = getPath(target, 'HTMLIFrameElement', 'prototype');
  if (!isObjectLike(prototype)) return;
  const descriptor = Reflect.getOwnPropertyDescriptor(prototype, name);
  const getter: unknown = descriptor?.get;
  if (!descriptor || !isFunction(getter)) return;
  const handler: ProxyHandler<UnknownFn> = {
    apply: (original, self: unknown, args: unknown[]): unknown => {
      const result: unknown = Reflect.apply(original, self, args);
      try {
        installOn(name === 'contentWindow' ? result : getProp(result, 'defaultView'));
      } catch {
        // Cross-origin frame: not reachable from here, and the script runs there on its own.
      }
      return result;
    },
  };
  Object.defineProperty(prototype, name, { ...descriptor, get: new Proxy(getter, handler) });
}

/**
 * Wrap a window's WebRTC APIs. Safe to call twice; does nothing when the window
 * has no `RTCPeerConnection`.
 * @param target - The window to patch (the page window, or a same-origin frame's).
 * @example
 * ```typescript
 * installOn(window);
 * new RTCPeerConnection(); // console: [WebRTC Logger] [pc#1] RTCPeerConnection created
 * ```
 */
export function installOn(target: unknown): void {
  if (!isObjectLike(target) || Reflect.get(target, INSTALLED) === true) return;
  const constructor = getProp(target, 'RTCPeerConnection');
  if (!isFunction(constructor)) return;
  Reflect.set(target, INSTALLED, true);

  const prototype = getProp(constructor, 'prototype');
  hookConstructor(target, constructor);
  hookMethod(prototype, 'createDataChannel', (self, _args, result) => {
    if (isPeerConnection(self) && isDataChannel(result)) watchChannel(result, track(self), 'local');
  });
  hookMethod(prototype, 'setRemoteDescription', (self, args) => {
    if (isPeerConnection(self)) logDescription(track(self), 'remote', args[0]);
  });
  hookMethod(prototype, 'setLocalDescription', (self, _args, result) => {
    if (isPeerConnection(self)) void logLocalDescription(self, result);
  });
  hookMethod(prototype, 'addIceCandidate', (self, args) => {
    if (!isPeerConnection(self)) return;
    const text = getProp(args[0], 'candidate');
    if (!isString(text) || text === '') return;
    const record = track(self);
    loggerFor(record).log('remote ICE candidate added', text);
    const candidate = parseCandidate(text);
    if (candidate) noteRemoteEndpoints(record, [candidate], 'addIceCandidate');
  });
  hookMethod(prototype, 'close', (self) => {
    if (!isPeerConnection(self)) return;
    const record = track(self);
    record.state = 'closed';
    loggerFor(record).log('closed', {
      bytesSent: record.bytesSent,
      bytesReceived: record.bytesReceived,
    });
  });
  hookMethod(getPath(target, 'RTCDataChannel', 'prototype'), 'send', (self, args) => {
    logSend(self, args[0]);
  });
  hookFrameAccessor(target, 'contentWindow');
  hookFrameAccessor(target, 'contentDocument');
}
