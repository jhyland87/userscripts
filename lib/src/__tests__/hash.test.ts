import { describe, expect, it } from 'vitest';
import { sha256Hex } from '../hash';

describe('sha256Hex', () => {
  it.each([
    ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
    ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
  ])('hashes %j', async (text, expected) => {
    await expect(sha256Hex(text)).resolves.toBe(expected);
  });

  it('hashes non-ASCII text as UTF-8', async () => {
    // printf 'é' | shasum -a 256
    await expect(sha256Hex('é')).resolves.toBe(
      '4a99557e4033c3539de2eb65472017cad5f9557f7a0625a09f1c3f6e2ba69c4c',
    );
  });
});
