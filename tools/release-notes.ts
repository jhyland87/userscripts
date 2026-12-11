// Write `release-notes.md` and `dist/manifest.json` for the release being published.
// Run on the tag, after `pnpm build`. A script counts as changed in this release when
// its version differs from the previous release tag's manifest.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { extractSection } from './changelog.ts';
import { previousReleaseTag, showFile } from './git.ts';
import {
  ROOT,
  SCRIPTS_DIR,
  fileHash,
  latestDownloadUrl,
  parseManifest,
  readManifest,
  readPackage,
  writeJson,
} from './packages.ts';
import { readArtifact } from './release-status.ts';

const tag = process.env.GITHUB_REF_NAME ?? 'unreleased';
const current = readManifest();
const prevTag = previousReleaseTag(true);
const prevText = prevTag ? showFile(prevTag, 'release-manifest.json') : undefined;
const previous = prevText ? parseManifest(prevText) : { scripts: {} };

const rows: string[] = [];
const sections: string[] = [];
const published: Record<string, { version: string; sha256: string; changed: boolean }> = {};

for (const [name, entry] of Object.entries(current.scripts).sort(([a], [b]) =>
  a.localeCompare(b),
)) {
  const changed = previous.scripts[name]?.version !== entry.version;
  const sha256 = fileHash(readArtifact(name));
  const title = readPackage(path.join(SCRIPTS_DIR, name)).description ?? '';
  published[name] = { version: entry.version, sha256, changed };
  rows.push(
    `| [${name}](${latestDownloadUrl(name)}) | ${entry.version} | ${changed ? '**updated**' : 'unchanged'} | \`${sha256.slice(0, 12)}\` |`,
  );
  if (!changed) continue;
  const changelog = readFileSync(path.join(SCRIPTS_DIR, name, 'CHANGELOG.md'), 'utf8');
  const notes = extractSection(changelog, entry.version) ?? '_No changelog entry._';
  sections.push(`### ${name} ${entry.version}\n\n${title ? `${title}\n\n` : ''}${notes}`);
}

const body = [
  `## Userscripts ${tag}`,
  '',
  'Click a name to install it. Installed scripts auto-update from these links; scripts marked',
  '"unchanged" are byte-identical to the previous release and will not update.',
  '',
  '| Script | Version | This release | SHA-256 |',
  '| --- | --- | --- | --- |',
  ...rows,
  '',
  ...(sections.length > 0 ? ['## Changes', '', sections.join('\n\n'), ''] : []),
  `Full SHA-256 hashes are in \`manifest.json\`.${prevTag ? ` Previous release: ${prevTag}.` : ''}`,
  '',
].join('\n');

writeFileSync(path.join(ROOT, 'release-notes.md'), body);
writeJson(path.join(ROOT, 'dist', 'manifest.json'), { tag, scripts: published });
console.log(body);
