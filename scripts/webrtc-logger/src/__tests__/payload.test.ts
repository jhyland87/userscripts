import { describe, expect, it } from 'vitest';
import { describePayload } from '../payload';

const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);

describe('describePayload', () => {
  it.each([
    ['a string', 'card=4111', { kind: 'string', bytes: 9, preview: 'card=4111' }],
    ['a multi-byte string', 'é', { kind: 'string', bytes: 2, preview: 'é' }],
    ['an ArrayBuffer', bytesOf('hello').buffer, { kind: 'binary', bytes: 5, preview: 'hello' }],
    [
      'a typed-array view',
      bytesOf('xxhelloxx').subarray(2, 7),
      { kind: 'binary', bytes: 5, preview: 'hello' },
    ],
    ['a Blob', new Blob(['abc']), { kind: 'blob', bytes: 3, preview: '' }],
    ['something else', 42, { kind: 'unknown', bytes: 0, preview: '' }],
  ])('%s', (_label, data, expected) => {
    expect(describePayload(data)).toEqual(expected);
  });

  it.each([
    ['a string', 'abcdef', 'abc…'],
    ['binary', bytesOf('abcdef'), 'abc…'],
  ])('truncates the preview of %s but reports the full size', (_label, data, preview) => {
    expect(describePayload(data, 3)).toMatchObject({ bytes: 6, preview });
  });
});
