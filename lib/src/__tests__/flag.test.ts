import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emitRemoteChange, gmStore, resetGm } from '../../testing/gm-stub';
import { createPersistedFlag } from '../flag';

const KEY = 'test:flag';

beforeEach(() => resetGm());

describe('createPersistedFlag', () => {
  it('uses the default until something is stored', async () => {
    const flag = createPersistedFlag(KEY, true);
    expect(flag.get()).toBe(true);
    await flag.load();
    expect(flag.get()).toBe(true);
  });

  it('prefers a stored boolean and ignores a stored value of the wrong type', async () => {
    gmStore.set(KEY, false);
    const stored = createPersistedFlag(KEY, true);
    await stored.load();
    expect(stored.get()).toBe(false);

    gmStore.set(KEY, 'false');
    const wrongType = createPersistedFlag(KEY, true);
    await wrongType.load();
    expect(wrongType.get()).toBe(true);
  });

  it('set() caches and persists the value', async () => {
    const flag = createPersistedFlag(KEY, false);
    expect(flag.set(true)).toBe(true);
    expect(flag.get()).toBe(true);
    await vi.waitFor(() => expect(gmStore.get(KEY)).toBe(true));
  });

  it('follows changes made in another tab, falling back to the default on delete', async () => {
    const flag = createPersistedFlag(KEY, false);
    await flag.load();
    emitRemoteChange(KEY, true);
    expect(flag.get()).toBe(true);
    emitRemoteChange(KEY, undefined);
    expect(flag.get()).toBe(false);
  });
});
