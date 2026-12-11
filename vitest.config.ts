import { defineConfig } from 'vitest/config';

// Each package owns its tests and config; the root only lists them, so
// `pnpm vitest run` here runs every package and `--project <name>` runs one.
export default defineConfig({
  test: {
    projects: ['lib', 'tools', 'scripts/*'],
    coverage: {
      provider: 'v8',
      include: ['lib/src/**', 'scripts/*/src/**'],
      exclude: ['**/__tests__/**'],
    },
  },
});
