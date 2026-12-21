import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/** Options for {@link defineProjectConfig}. */
export interface ProjectConfigOptions {
  /** Project name shown in Vitest output. */
  readonly name: string;
  /** Default environment; DOM test files opt in with `// @vitest-environment happy-dom`. */
  readonly environment?: 'node' | 'happy-dom';
}

const GM_STUB = fileURLToPath(new URL('../lib/testing/gm-stub.ts', import.meta.url));
const SETUP = fileURLToPath(new URL('./vitest.setup.ts', import.meta.url));

/**
 * Vitest config for one package. Tests live inside the package (`src/**\/__tests__`
 * and `test/`), and `vite-plugin-monkey/dist/client` is swapped for the in-memory GM fake.
 * @param packageUrl - `import.meta.url` of the package's `vitest.config.ts`.
 * @param options - Name and default environment.
 * @returns The Vitest config.
 */
export function defineProjectConfig(packageUrl: string, options: ProjectConfigOptions) {
  return defineConfig({
    root: fileURLToPath(new URL('.', packageUrl)),
    resolve: {
      alias: [{ find: /^vite-plugin-monkey\/dist\/client$/, replacement: GM_STUB }],
    },
    test: {
      name: options.name,
      environment: options.environment ?? 'node',
      // happy-dom 21 leaves iframes without a window unless this is on.
      environmentOptions: { happyDOM: { settings: { enableIframePageLoading: true } } },
      globals: true,
      include: ['src/**/__tests__/**/*.test.ts', 'test/**/*.test.ts', '__tests__/**/*.test.ts'],
      setupFiles: [SETUP],
    },
  });
}
