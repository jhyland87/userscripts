// Runs before every test file in every package. Tests must never hit the network:
// any fetch that isn't explicitly mocked throws.
import { vi } from 'vitest';

vi.stubGlobal(
  'fetch',
  vi.fn(() => {
    throw new Error('All fetch calls must be mocked! Use vi.mocked(fetch).mockResolvedValue(...)');
  }),
);
