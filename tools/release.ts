// `pnpm release` — cut a release locally, then push the tag to publish it.
//
//   pnpm release --dry                  report what would be bumped; change nothing
//   pnpm release                        bump changed scripts, update manifest, changelogs and the
//                                       root README's versions, commit, tag
//   pnpm release --bump name=minor      bump that script by minor/major instead of patch
//   pnpm release --init                 record current versions/hashes without bumping (first run)
//   pnpm release --no-git               do everything except commit and tag
//
// A script's version only goes up when its build output (minus the @version line)
// differs from the last release, so unchanged scripts never trigger an auto-update.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { promoteUnreleased } from './changelog.ts';
import { git } from './git.ts';
import { MANIFEST_PATH, ROOT, SCRIPTS_DIR, writeJson, type ManifestEntry } from './packages.ts';
import { setReadmeVersions } from './readme-versions.ts';
import { collectStatus, missingChangelogs, type ScriptStatus } from './release-status.ts';
import { bump, compare, isBumpLevel, type BumpLevel } from './semver.ts';

const LIB_ONLY_NOTE = '### Changed\n\n- Rebuilt with updated shared library code.';

const { values } = parseArgs({
  options: {
    dry: { type: 'boolean', default: false },
    init: { type: 'boolean', default: false },
    'no-git': { type: 'boolean', default: false },
    'skip-build': { type: 'boolean', default: false },
    bump: { type: 'string', multiple: true, default: [] },
  },
});

/**
 * Run a command, exiting the process if it fails.
 * @param command - Executable.
 * @param args - Arguments.
 */
function run(command: string, args: string[]): void {
  const result = spawnSync(command, args, { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

/** Build every script and collect artifacts into `dist/`. */
function buildAll(): void {
  run('pnpm', ['build']);
}

/**
 * Parse `--bump name=level` flags.
 * @param flags - Raw flag values.
 * @returns Script name → level.
 */
function parseBumps(flags: readonly string[]): Map<string, BumpLevel> {
  const bumps = new Map<string, BumpLevel>();
  for (const flag of flags) {
    const [name, level = 'patch'] = flag.split('=');
    if (!name || !isBumpLevel(level)) {
      console.error(`Bad --bump "${flag}"; expected name=patch|minor|major`);
      process.exit(2);
    }
    bumps.set(name, level);
  }
  return bumps;
}

/**
 * The version a changed script releases as.
 * @param status - The script's status.
 * @param level - Requested bump level.
 * @returns The new version.
 */
function nextVersion(status: ScriptStatus, level: BumpLevel): string {
  // Never released: ship at the version in package.json.
  if (!status.released) return status.packageVersion;
  // Already bumped by hand past the released version: keep it.
  if (compare(status.packageVersion, status.released.version) > 0) return status.packageVersion;
  return bump(status.released.version, level);
}

/**
 * A tag name for today that doesn't exist yet: `release-YYYY.MM.DD`, then `.2`, `.3`, ….
 * @param date - Today, `YYYY-MM-DD`.
 * @returns The tag.
 */
function nextTag(date: string): string {
  const base = `release-${date.replaceAll('-', '.')}`;
  const existing = new Set(git('tag', '--list', `${base}*`).split('\n'));
  if (!existing.has(base)) return base;
  let n = 2;
  while (existing.has(`${base}.${n}`)) n += 1;
  return `${base}.${n}`;
}

if (!values['skip-build']) buildAll();
const bumps = parseBumps(values.bump);
const statuses = collectStatus();
const today = new Date().toISOString().slice(0, 10);

for (const name of bumps.keys()) {
  if (!statuses.some((s) => s.name === name)) {
    console.error(`--bump: unknown script "${name}"`);
    process.exit(2);
  }
}

if (values.init) {
  const scripts: Record<string, ManifestEntry> = {};
  for (const s of statuses) scripts[s.name] = { version: s.packageVersion, sha256: s.hash };
  writeJson(MANIFEST_PATH, { scripts });
  console.log(`Recorded ${statuses.length} scripts in release-manifest.json (no versions bumped).`);
  process.exit(0);
}

const toRelease = statuses.filter((s) => s.changed || bumps.has(s.name));
const plan = toRelease.map((s) => ({
  status: s,
  version: nextVersion(s, bumps.get(s.name) ?? 'patch'),
}));

console.log('\nScript                         Released   Next       Reason');
for (const s of statuses) {
  const entry = plan.find((p) => p.status.name === s.name);
  let reason = 'unchanged';
  if (!s.released) reason = 'first release';
  else if (s.changed) reason = s.ownFilesChanged ? 'own code changed' : 'shared lib changed';
  else if (bumps.has(s.name)) reason = 'forced bump';
  console.log(
    `${s.name.padEnd(30)} ${(s.released?.version ?? '-').padEnd(10)} ${(entry?.version ?? '-').padEnd(10)} ${reason}`,
  );
}

const missing = missingChangelogs(statuses);
if (missing.length > 0) {
  console.error(
    `\nAdd an [Unreleased] CHANGELOG.md entry before releasing: ${missing.join(', ')}` +
      '\n(Scripts that only picked up shared lib changes get an entry automatically.)',
  );
  process.exit(1);
}

if (plan.length === 0) {
  console.log('\nNothing changed since the last release; no release needed.');
  process.exit(0);
}
if (values.dry) {
  console.log('\nDry run: nothing written.');
  process.exit(0);
}

for (const { status, version } of plan) {
  const dir = path.join(SCRIPTS_DIR, status.name);
  const pkgFile = path.join(dir, 'package.json');
  const pkg = readFileSync(pkgFile, 'utf8');
  writeFileSync(pkgFile, pkg.replace(/("version":\s*")[^"]+(")/, `$1${version}$2`));
  const changelogFile = path.join(dir, 'CHANGELOG.md');
  const changelog = readFileSync(changelogFile, 'utf8');
  writeFileSync(changelogFile, promoteUnreleased(changelog, version, today, LIB_ONLY_NOTE));
}

// Rebuild so the artifacts carry the new @version lines, then record the release.
buildAll();
const scripts: Record<string, ManifestEntry> = {};
for (const s of collectStatus()) scripts[s.name] = { version: s.packageVersion, sha256: s.hash };
writeJson(MANIFEST_PATH, { scripts });

// Keep the root README's Version column current; Prettier re-pads the table.
const readmeFile = path.join(ROOT, 'README.md');
const versions = Object.fromEntries(Object.entries(scripts).map(([name, s]) => [name, s.version]));
writeFileSync(readmeFile, setReadmeVersions(readFileSync(readmeFile, 'utf8'), versions));
run('pnpm', ['exec', 'prettier', '--write', readmeFile]);

const summary = plan.map((p) => `${p.status.name}@${p.version}`).join(', ');
if (values['no-git']) {
  console.log(`\nPrepared ${summary}. Commit and tag it yourself (--no-git).`);
  process.exit(0);
}
const tag = nextTag(today);
const files = [
  'release-manifest.json',
  'README.md',
  ...plan.flatMap((p) => [
    `scripts/${p.status.name}/package.json`,
    `scripts/${p.status.name}/CHANGELOG.md`,
  ]),
];
git('add', ...files);
git('commit', '-m', `chore(release): ${summary}`);
git('tag', '-a', tag, '-m', summary);
console.log(
  `\nCommitted and tagged ${tag}: ${summary}\nPublish it with:\n\n  git push --follow-tags\n`,
);
