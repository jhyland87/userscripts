/** What the logger has seen of one `RTCPeerConnection`. */
export interface ConnectionRecord {
  readonly id: number;
  readonly createdAt: string;
  readonly pageUrl: string;
  /** Call stack of the code that created (or first used) the connection. */
  readonly createdBy: string;
  /** Remote endpoints named in SDP or ICE candidates, as `ip:port/protocol (type)`. */
  readonly remoteEndpoints: Set<string>;
  /** Labels of the connection's data channels. */
  readonly channels: string[];
  state: string;
  /** The endpoint the browser actually connected to, once known. */
  connectedTo?: string;
  bytesSent: number;
  bytesReceived: number;
}

/** One row of the console summary table. */
export interface SummaryRow {
  readonly id: number;
  readonly createdAt: string;
  readonly state: string;
  readonly connectedTo: string;
  readonly remoteEndpoints: string;
  readonly channels: string;
  readonly bytesSent: number;
  readonly bytesReceived: number;
}

const records: ConnectionRecord[] = [];

/**
 * Start a record for a newly seen connection.
 * @param pageUrl - URL of the page that owns the connection.
 * @param createdBy - Call stack of the creating code.
 * @returns The new record.
 */
export function createRecord(pageUrl: string, createdBy: string): ConnectionRecord {
  const record: ConnectionRecord = {
    id: records.length + 1,
    createdAt: new Date().toISOString(),
    pageUrl,
    createdBy,
    remoteEndpoints: new Set(),
    channels: [],
    state: 'new',
    bytesSent: 0,
    bytesReceived: 0,
  };
  records.push(record);
  return record;
}

/**
 * Every connection seen since the page loaded.
 * @returns The records, oldest first.
 */
export function getRecords(): readonly ConnectionRecord[] {
  return records;
}

/**
 * The records flattened into rows for `console.table`.
 * @returns One row per connection.
 * @example
 * ```typescript
 * log.table(summarize());
 * ```
 */
export function summarize(): SummaryRow[] {
  return records.map((record) => ({
    id: record.id,
    createdAt: record.createdAt,
    state: record.state,
    connectedTo: record.connectedTo ?? '',
    remoteEndpoints: [...record.remoteEndpoints].join(', '),
    channels: record.channels.join(', '),
    bytesSent: record.bytesSent,
    bytesReceived: record.bytesReceived,
  }));
}
