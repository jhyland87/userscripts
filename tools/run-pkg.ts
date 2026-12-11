// `pnpm test:pkg <name>` / `pnpm build:pkg <name>`: run one package's script by
// folder name, with a helpful error listing the valid names.
import { spawnSync } from 'node:child_process';
import { listScripts } from './packages.ts';

const [script, name, ...rest] = process.argv.slice(2);
const packages = ['lib', 'tools', ...listScripts()];

if (!script || !name) {
  console.error(
    `Usage: pnpm ${script ?? '<test|build>'}:pkg <name>\nPackages: ${packages.join(', ')}`,
  );
  process.exit(2);
}
if (!packages.includes(name)) {
  console.error(`Unknown package "${name}". Packages: ${packages.join(', ')}`);
  process.exit(2);
}

const filter = name === 'lib' || name === 'tools' ? `@userscripts/${name}` : name;
const result = spawnSync('pnpm', ['--filter', filter, script, ...rest], { stdio: 'inherit' });
process.exit(result.status ?? 1);
