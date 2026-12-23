/** Size and a readable preview of one data-channel message. */
export interface PayloadInfo {
  readonly kind: 'string' | 'binary' | 'blob' | 'unknown';
  readonly bytes: number;
  /** The start of the message as text; empty for blobs. */
  readonly preview: string;
}

/** Most characters (or bytes, for binary) of a message shown in the log. */
export const MAX_PREVIEW = 500;

/**
 * Whether a value carries a given `Object.prototype.toString` tag. Unlike
 * `instanceof`, this also matches objects made in another frame.
 * @param value - Any value.
 * @param tag - The tag, e.g. `ArrayBuffer`.
 * @returns `true` when the tag matches.
 */
function hasTag(value: unknown, tag: string): boolean {
  return Object.prototype.toString.call(value) === `[object ${tag}]`;
}

/**
 * Whether a value is an `ArrayBuffer` from any frame.
 * @param value - Any value.
 * @returns `true` for an ArrayBuffer.
 */
function isArrayBuffer(value: unknown): value is ArrayBuffer {
  return hasTag(value, 'ArrayBuffer');
}

/**
 * Whether a value is a `Blob` from any frame.
 * @param value - Any value.
 * @returns `true` for a Blob.
 */
function isBlob(value: unknown): value is Blob {
  return value instanceof Blob || hasTag(value, 'Blob') || hasTag(value, 'File');
}

/**
 * Describe a binary message, decoding its first bytes as UTF-8 for the preview.
 * @param bytes - The message bytes.
 * @param maxPreview - Most bytes to decode.
 * @returns The payload info.
 */
function describeBytes(bytes: Uint8Array, maxPreview: number): PayloadInfo {
  const preview = new TextDecoder().decode(bytes.subarray(0, maxPreview));
  const suffix = bytes.byteLength > maxPreview ? '…' : '';
  return { kind: 'binary', bytes: bytes.byteLength, preview: `${preview}${suffix}` };
}

/**
 * Size and preview of anything passed to `RTCDataChannel.send` or received in a
 * `message` event.
 * @param data - The message data.
 * @param maxPreview - Most characters or bytes kept in the preview.
 * @returns The payload info.
 * @example
 * ```typescript
 * describePayload('card=4111…'); // { kind: 'string', bytes: 10, preview: 'card=4111…' }
 * ```
 */
export function describePayload(data: unknown, maxPreview = MAX_PREVIEW): PayloadInfo {
  if (typeof data === 'string') {
    const preview = data.length > maxPreview ? `${data.slice(0, maxPreview)}…` : data;
    return { kind: 'string', bytes: new TextEncoder().encode(data).byteLength, preview };
  }
  if (isArrayBuffer(data)) return describeBytes(new Uint8Array(data), maxPreview);
  if (ArrayBuffer.isView(data)) {
    return describeBytes(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), maxPreview);
  }
  if (isBlob(data)) return { kind: 'blob', bytes: data.size, preview: '' };
  return { kind: 'unknown', bytes: 0, preview: '' };
}
