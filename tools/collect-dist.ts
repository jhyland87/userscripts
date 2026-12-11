// Copy every built `scripts/<name>/dist/<name>.user.js` into the root `dist/`,
// which is what the release uploads.
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { ROOT, artifactPath, listScripts } from './packages.ts';

const out = path.join(ROOT, 'dist');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const missing: string[] = [];
for (const name of listScripts()) {
  const file = artifactPath(name);
  if (!existsSync(file)) {
    missing.push(name);
    continue;
  }
  copyFileSync(file, path.join(out, path.basename(file)));
}
if (missing.length > 0) {
  console.error(`No build output for: ${missing.join(', ')}`);
  process.exit(1);
}
console.log(`Collected ${listScripts().length} userscripts into dist/`);
