/**
 * SHA-256 of a string's UTF-8 bytes, as lowercase hex (Web Crypto, so it needs
 * a secure context).
 *
 * @param text - The text to hash.
 * @returns The 64-character hex digest.
 * @example
 * ```typescript
 * await sha256Hex('abc');
 * // 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
 * ```
 * @category Utilities
 * @group Hashing
 * @source
 */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
