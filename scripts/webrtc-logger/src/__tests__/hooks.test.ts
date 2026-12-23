// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installOn } from '../hooks';
import { getRecords, type ConnectionRecord } from '../tracker';

const REMOTE_SDP = [
  'v=0',
  'a=ice-ufrag:abcd1234',
  'm=application 3479 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 203.0.113.7',
  'a=candidate:1 1 UDP 1803930525 203.0.113.7 3479 typ host',
  '',
].join('\r\n');

class FakeDataChannel extends EventTarget {
  readonly protocol = '';
  readonly ordered = true;
  readonly negotiated = false;
  readonly sent: unknown[] = [];

  constructor(readonly label: string) {
    super();
  }

  send(data: unknown): void {
    this.sent.push(data);
  }
}

class FakePeerConnection extends EventTarget {
  connectionState = 'new';
  iceConnectionState = 'new';
  localDescription: { type: string; sdp: string } | null = null;

  constructor(readonly configuration?: unknown) {
    super();
  }

  createDataChannel(label: string): FakeDataChannel {
    return new FakeDataChannel(label);
  }

  setLocalDescription(description: { type: string; sdp: string }): Promise<void> {
    this.localDescription = description;
    return Promise.resolve();
  }

  setRemoteDescription(_description: unknown): Promise<void> {
    return Promise.resolve();
  }

  addIceCandidate(_candidate: unknown): Promise<void> {
    return Promise.resolve();
  }

  getStats(): Promise<Map<string, unknown>> {
    return Promise.resolve(
      new Map<string, unknown>([
        [
          'pair',
          { type: 'candidate-pair', state: 'succeeded', nominated: true, remoteCandidateId: 'r' },
        ],
        [
          'r',
          { id: 'r', address: '203.0.113.7', port: 3479, protocol: 'udp', candidateType: 'host' },
        ],
      ]),
    );
  }

  close(): void {
    this.connectionState = 'closed';
  }
}

interface FakeWindow {
  RTCPeerConnection: typeof FakePeerConnection;
  webkitRTCPeerConnection: typeof FakePeerConnection;
  RTCDataChannel: typeof FakeDataChannel;
}

/** A window-like object with fresh, unpatched fake WebRTC classes. */
const makeWindow = (): FakeWindow => {
  class PeerConnection extends FakePeerConnection {}
  class DataChannel extends FakeDataChannel {}
  PeerConnection.prototype.createDataChannel = (label: string) => new DataChannel(label);
  return {
    RTCPeerConnection: PeerConnection,
    webkitRTCPeerConnection: PeerConnection,
    RTCDataChannel: DataChannel,
  };
};

const lastRecord = (): ConnectionRecord => getRecords().at(-1) as ConnectionRecord;

/** Every console line written so far, as one string per call. */
const logged = (): string[] =>
  [console.log, console.info, console.warn].flatMap((method) =>
    vi.mocked(method).mock.calls.map((call) => String(call[0])),
  );

let fakeWindow: FakeWindow;

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  fakeWindow = makeWindow();
  installOn(fakeWindow);
});

afterEach(() => vi.restoreAllMocks());

describe('installOn', () => {
  it('logs a new connection and still hands the page a real instance', () => {
    const before = getRecords().length;
    const connection = new fakeWindow.RTCPeerConnection({ iceServers: [] });

    expect(connection).toBeInstanceOf(FakePeerConnection);
    expect(connection.configuration).toEqual({ iceServers: [] });
    expect(getRecords()).toHaveLength(before + 1);
    expect(logged().some((line) => line.includes('RTCPeerConnection created'))).toBe(true);
  });

  it('wraps the legacy webkit alias and the prototype constructor too', () => {
    expect(fakeWindow.webkitRTCPeerConnection).toBe(fakeWindow.RTCPeerConnection);
    expect(fakeWindow.RTCPeerConnection.prototype.constructor).toBe(fakeWindow.RTCPeerConnection);
  });

  it('does not wrap twice', () => {
    const wrapped = fakeWindow.RTCPeerConnection;
    installOn(fakeWindow);
    expect(fakeWindow.RTCPeerConnection).toBe(wrapped);
  });

  it('ignores a window without WebRTC', () => {
    const bare = {};
    installOn(bare);
    expect(bare).toEqual({});
  });

  it('warns about the remote endpoint named in a remote description', async () => {
    const connection = new fakeWindow.RTCPeerConnection();
    await connection.setRemoteDescription({ type: 'answer', sdp: REMOTE_SDP });

    expect([...lastRecord().remoteEndpoints]).toEqual(['203.0.113.7:3479/udp (host)']);
    expect(logged().some((line) => line.includes('remote endpoint 203.0.113.7:3479/udp'))).toBe(
      true,
    );
  });

  it('records endpoints added through addIceCandidate', async () => {
    const connection = new fakeWindow.RTCPeerConnection();
    await connection.addIceCandidate({
      candidate: 'candidate:1 1 udp 1 198.51.100.9 443 typ relay',
    });

    expect([...lastRecord().remoteEndpoints]).toEqual(['198.51.100.9:443/udp (relay)']);
  });

  it('logs the local description once it is set', async () => {
    const connection = new fakeWindow.RTCPeerConnection();
    await connection.setLocalDescription({ type: 'offer', sdp: REMOTE_SDP });
    await Promise.resolve();

    expect(logged().some((line) => line.includes('local description (offer)'))).toBe(true);
    expect(lastRecord().remoteEndpoints.size).toBe(0);
  });

  it('counts and previews data-channel traffic in both directions', () => {
    const connection = new fakeWindow.RTCPeerConnection();
    const channel = connection.createDataChannel('https://shop.example/checkout');
    channel.send('card=4111');
    channel.dispatchEvent(new MessageEvent('message', { data: 'payload' }));

    expect(channel.sent).toEqual(['card=4111']);
    expect(lastRecord()).toMatchObject({
      channels: ['https://shop.example/checkout'],
      bytesSent: 9,
      bytesReceived: 7,
    });
    expect(vi.mocked(console.warn)).toHaveBeenCalledWith(
      expect.stringContaining('sent 9 bytes (string)'),
      'card=4111',
    );
  });

  it('watches channels opened by the remote peer', () => {
    const connection = new fakeWindow.RTCPeerConnection();
    const channel = new fakeWindow.RTCDataChannel('from-peer');
    connection.dispatchEvent(Object.assign(new Event('datachannel'), { channel }));
    channel.dispatchEvent(new MessageEvent('message', { data: 'abc' }));

    expect(lastRecord()).toMatchObject({ channels: ['from-peer'], bytesReceived: 3 });
  });

  it('reports the endpoint the browser actually connected to', async () => {
    const connection = new fakeWindow.RTCPeerConnection();
    connection.connectionState = 'connected';
    connection.dispatchEvent(new Event('connectionstatechange'));

    await vi.waitFor(() => {
      expect(lastRecord().connectedTo).toBe('203.0.113.7:3479/udp (host)');
    });
    expect(lastRecord().state).toBe('connected');
  });

  it('tracks a connection created through an unwrapped constructor on first use', () => {
    const fresh = makeWindow();
    const Unwrapped = fresh.RTCPeerConnection;
    installOn(fresh);
    const before = getRecords().length;
    const connection = new Unwrapped();
    expect(getRecords()).toHaveLength(before);

    connection.close();
    expect(getRecords()).toHaveLength(before + 1);
    expect(lastRecord().state).toBe('closed');
  });
});
