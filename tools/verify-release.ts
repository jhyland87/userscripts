// CI gate. Run after `pnpm build`.
//
//   node tools/verify-release.ts         (tag builds) every artifact must match release-manifest.json
//   node tools/verify-release.ts --dry   (PR builds) report what the next release would bump, and fail
//                                       only when a script's own code changed with no changelog entry
import { parseArgs } from 'node:util';
import { metaValue, parseMetadata } from './userscript-meta.ts';
import { collectStatus, missingChangelogs, readArtifact } from './release-status.ts';

const { values } = parseArgs({ options: { dry: { type: 'boolean', default: false } } });
const statuses = collectStatus();
const errors: string[] = [];

for (const s of statuses) {
  const built = metaValue(parseMetadata(readArtifact(s.name)), 'version');
  if (built !== s.packageVersion) {
    errors.push(
      `${s.name}: built @version ${built ?? '(none)'} ≠ package.json ${s.packageVersion}`,
    );
  }
}

if (values.dry) {
  for (const s of statuses.filter((status) => status.changed)) {
    const why = s.released ? 'build output changed' : 'not released yet';
    console.log(`::notice::${s.name} will be released at the next \`pnpm release\` (${why}).`);
  }
  for (const name of missingChangelogs(statuses)) {
    errors.push(`${name}: code changed but scripts/${name}/CHANGELOG.md has no [Unreleased] entry`);
  }
} else {
  for (const s of statuses) {
    if (!s.released) {
      errors.push(`${s.name}: missing from release-manifest.json — run \`pnpm release\``);
      continue;
    }
    if (s.changed)
      errors.push(`${s.name}: build differs from release-manifest.json — run \`pnpm release\``);
    if (s.released.version !== s.packageVersion) {
      errors.push(
        `${s.name}: manifest version ${s.released.version} ≠ package.json ${s.packageVersion}`,
      );
    }
  }
}

for (const error of errors) console.log(`::error::${error}`);
if (errors.length > 0) process.exit(1);
console.log(`verify-release${values.dry ? ' --dry' : ''}: ${statuses.length} scripts OK`);
