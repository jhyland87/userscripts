import { describe, expect, it } from 'vitest';
import { formatEndpoint, parseCandidate, summarizeSdp } from '../sdp';

// Shaped like the hand-built answer a skimmer feeds to setRemoteDescription.
const FORGED_ANSWER = [
  'v=0',
  'o=- 0 0 IN IP4 0.0.0.0',
  's=-',
  't=0 0',
  'a=group:BUNDLE 0',
  'a=ice-ufrag:abcd1234',
  'a=ice-pwd:secretsecretsecretsecret',
  'a=fingerprint:sha-256 9E:BB:2A',
  'a=setup:passive',
  'm=application 3479 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 203.0.113.7',
  'a=mid:0',
  'a=sctp-port:5000',
  'a=candidate:1 1 UDP 1803930525 203.0.113.7 3479 typ host',
  '',
].join('\r\n');

describe('parseCandidate', () => {
  it.each([
    [
      'a bare candidate',
      'candidate:1 1 UDP 1803930525 203.0.113.7 3479 typ host',
      { protocol: 'udp', address: '203.0.113.7', port: 3479, type: 'host' },
    ],
    [
      'an SDP attribute line',
      'a=candidate:842163049 1 tcp 1518280447 2001:db8::1 9 typ srflx raddr ::1 rport 9',
      { protocol: 'tcp', address: '2001:db8::1', port: 9, type: 'srflx' },
    ],
    ['an empty end-of-candidates marker', '', undefined],
    ['unrelated text', 'a=mid:0', undefined],
  ])('%s', (_label, line, expected) => {
    expect(parseCandidate(line)).toEqual(expected);
  });
});

describe('formatEndpoint', () => {
  it.each([
    [
      { protocol: 'udp', address: '203.0.113.7', port: 3479, type: 'host' },
      '203.0.113.7:3479/udp (host)',
    ],
    [
      { protocol: 'tcp', address: '2001:db8::1', port: 9, type: 'srflx' },
      '[2001:db8::1]:9/tcp (srflx)',
    ],
  ])('%o → %s', (candidate, expected) => {
    expect(formatEndpoint(candidate)).toBe(expected);
  });
});

describe('summarizeSdp', () => {
  it('pulls the remote address, candidate and ICE identity out of a forged answer', () => {
    expect(summarizeSdp(FORGED_ANSWER)).toEqual({
      media: ['application 3479 UDP/DTLS/SCTP webrtc-datachannel'],
      connectionAddresses: ['203.0.113.7'],
      candidates: [{ protocol: 'udp', address: '203.0.113.7', port: 3479, type: 'host' }],
      iceUfrag: 'abcd1234',
      fingerprint: 'sha-256 9E:BB:2A',
    });
  });

  it('skips unspecified connection addresses', () => {
    const summary = summarizeSdp(
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel\nc=IN IP4 0.0.0.0\n',
    );
    expect(summary.connectionAddresses).toEqual([]);
    expect(summary.candidates).toEqual([]);
    expect(summary.iceUfrag).toBeUndefined();
  });
});
