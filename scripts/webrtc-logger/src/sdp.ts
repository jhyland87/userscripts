/** One ICE candidate: where a peer says it can be reached. */
export interface IceCandidateInfo {
  readonly protocol: string;
  readonly address: string;
  readonly port: number;
  /** `host`, `srflx`, `prflx` or `relay`. */
  readonly type: string;
}

/** The parts of a session description worth reading at a glance. */
export interface SdpSummary {
  /** `m=` lines, e.g. `application 3479 UDP/DTLS/SCTP webrtc-datachannel`. */
  readonly media: readonly string[];
  /** Addresses from `c=` lines, without the unspecified `0.0.0.0` / `::`. */
  readonly connectionAddresses: readonly string[];
  readonly candidates: readonly IceCandidateInfo[];
  readonly iceUfrag?: string;
  readonly fingerprint?: string;
}

const CANDIDATE_PATTERN = /candidate:\S+ \d+ (\S+) \d+ (\S+) (\d+) typ (\S+)/i;
const UNSPECIFIED_ADDRESSES: ReadonlySet<string> = new Set(['0.0.0.0', '::']);

/**
 * Parse an ICE candidate line, with or without its `a=` prefix.
 * @param line - The candidate text.
 * @returns The candidate, or `undefined` when the text isn't one.
 * @example
 * ```typescript
 * parseCandidate('candidate:1 1 UDP 1803930525 203.0.113.7 3479 typ host');
 * // { protocol: 'udp', address: '203.0.113.7', port: 3479, type: 'host' }
 * ```
 */
export function parseCandidate(line: string): IceCandidateInfo | undefined {
  const match = CANDIDATE_PATTERN.exec(line);
  if (!match) return undefined;
  const [, protocol = '', address = '', port = '', type = ''] = match;
  return { protocol: protocol.toLowerCase(), address, port: Number(port), type };
}

/**
 * `ip:port/protocol (type)` for a candidate, with IPv6 addresses bracketed.
 * @param candidate - The candidate.
 * @returns The endpoint text.
 * @example
 * ```typescript
 * formatEndpoint({ protocol: 'udp', address: '203.0.113.7', port: 3479, type: 'host' });
 * // '203.0.113.7:3479/udp (host)'
 * ```
 */
export function formatEndpoint(candidate: IceCandidateInfo): string {
  const host = candidate.address.includes(':') ? `[${candidate.address}]` : candidate.address;
  return `${host}:${candidate.port}/${candidate.protocol} (${candidate.type})`;
}

/**
 * Pull the media lines, addresses, candidates and ICE identity out of an SDP blob.
 * @param sdp - The session description text.
 * @returns The summary.
 * @example
 * ```typescript
 * summarizeSdp(answer.sdp).candidates; // [{ address: '203.0.113.7', port: 3479, ... }]
 * ```
 */
export function summarizeSdp(sdp: string): SdpSummary {
  const media: string[] = [];
  const connectionAddresses: string[] = [];
  const candidates: IceCandidateInfo[] = [];
  let iceUfrag: string | undefined;
  let fingerprint: string | undefined;

  for (const line of sdp.split(/\r?\n/)) {
    if (line.startsWith('m=')) {
      media.push(line.slice(2));
    } else if (line.startsWith('c=')) {
      const address = line.split(' ')[2];
      if (address && !UNSPECIFIED_ADDRESSES.has(address) && !connectionAddresses.includes(address))
        connectionAddresses.push(address);
    } else if (line.startsWith('a=candidate:')) {
      const candidate = parseCandidate(line);
      if (candidate) candidates.push(candidate);
    } else if (line.startsWith('a=ice-ufrag:')) {
      iceUfrag ??= line.slice('a=ice-ufrag:'.length);
    } else if (line.startsWith('a=fingerprint:')) {
      fingerprint ??= line.slice('a=fingerprint:'.length);
    }
  }

  return {
    media,
    connectionAddresses,
    candidates,
    ...(iceUfrag !== undefined && { iceUfrag }),
    ...(fingerprint !== undefined && { fingerprint }),
  };
}
