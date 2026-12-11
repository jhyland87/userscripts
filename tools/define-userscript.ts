/**
 * The one place a userscript's Vite build is configured. Each
 * `scripts/<name>/vite.config.ts` passes only what is specific to it.
 * @module
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type UserConfigFnObject } from 'vite';
import mkcert from 'vite-plugin-mkcert';
import monkey, { type MonkeyUserScript } from 'vite-plugin-monkey';
import { ARTIFACT_SUFFIX, githubRepo, latestDownloadUrl, readPackage } from './packages.ts';

/** Metadata the factory fills in itself; a script must not set these. */
type DerivedKeys =
  'version' | 'namespace' | 'homepage' | 'homepageURL' | 'supportURL' | 'updateURL' | 'downloadURL';

/** What a script declares: its own metadata, minus the derived keys. */
export interface UserscriptOptions {
  /** Metadata block values (`name`, `match`, `grant`, `run-at`, …). */
  readonly userscript: Omit<MonkeyUserScript, DerivedKeys> & { readonly name: string };
  /** Entry module, relative to the package (default `src/main.ts`). */
  readonly entry?: string;
  /**
   * Keep the `@namespace` a script had before it moved into this repo. Managers identify a
   * script by name + namespace, so changing it would install a second copy instead of updating.
   */
  readonly legacyNamespace?: string;
}

/**
 * Build the Vite config for one userscript package.
 *
 * Derives the artifact name (`<folder>.user.js`), `@version` (package.json),
 * `@namespace`/`@homepage`/`@supportURL` (root repository) and
 * `@updateURL`/`@downloadURL` (the latest-release asset), so those can never
 * drift between packages.
 * @param packageUrl - `import.meta.url` of the package's `vite.config.ts`.
 * @param options - The script's own metadata.
 * @returns The Vite config.
 * @example
 * ```typescript
 * export default defineUserscriptConfig(import.meta.url, {
 *   userscript: { name: 'Trackpad Video Scrub', match: ['*://*\/*'], grant: 'none' },
 * });
 * ```
 */
export function defineUserscriptConfig(
  packageUrl: string,
  options: UserscriptOptions,
): UserConfigFnObject {
  const dir = path.dirname(fileURLToPath(packageUrl));
  const name = path.basename(dir);
  const pkg = readPackage(dir);
  const repo = githubRepo();
  const downloadUrl = latestDownloadUrl(name);

  return defineConfig(({ command }) => ({
    root: dir,
    plugins: [
      // HTTPS dev server so `pnpm dev` can inject into HTTPS pages without mixed-content blocks.
      ...(command === 'serve' ? [mkcert()] : []),
      monkey({
        entry: options.entry ?? 'src/main.ts',
        userscript: {
          ...(pkg.description !== undefined && { description: pkg.description }),
          author: 'Justin Hyland',
          license: 'MIT',
          ...options.userscript,
          version: pkg.version,
          namespace: options.legacyNamespace ?? `https://github.com/${repo}`,
          homepage: `https://github.com/${repo}/tree/main/scripts/${name}`,
          supportURL: `https://github.com/${repo}/issues`,
          updateURL: downloadUrl,
          downloadURL: downloadUrl,
        },
        build: {
          fileName: `${name}${ARTIFACT_SUFFIX}`,
          // Grants are listed explicitly; autoGrant misses `GM.x` member access.
          autoGrant: false,
        },
      }),
    ],
    // Readable, diffable output; userscript managers show the source.
    build: { minify: false, cssMinify: false, emptyOutDir: true },
  }));
}
