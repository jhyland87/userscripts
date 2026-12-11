// `pnpm ai:sync`: regenerate the Claude copies of Cursor rules and the Cursor copies of Claude
// subagents. `pnpm ai:check` (CI) fails if any generated file is stale, missing or orphaned.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { format, resolveConfig } from 'prettier';
import { claudeAgentToCursor, cursorRuleToClaude } from './ai-config.ts';
import { ROOT } from './packages.ts';

const { values } = parseArgs({ options: { check: { type: 'boolean', default: false } } });

/** One generated-file mapping. */
interface Mapping {
  readonly sourceDir: string;
  readonly sourceExt: string;
  readonly targetDir: string;
  readonly targetExt: string;
  readonly convert: (text: string, sourcePath: string) => string;
}

const MAPPINGS: readonly Mapping[] = [
  {
    sourceDir: '.cursor/rules',
    sourceExt: '.mdc',
    targetDir: '.claude/rules',
    targetExt: '.md',
    convert: cursorRuleToClaude,
  },
  {
    sourceDir: '.claude/agents',
    sourceExt: '.md',
    targetDir: '.cursor/agents',
    targetExt: '.md',
    convert: claudeAgentToCursor,
  },
];

/**
 * Every file with `ext` under `dir`, recursively, as paths relative to `dir`.
 * @param dir - Absolute directory.
 * @param ext - Extension including the dot.
 * @returns Relative file paths, sorted.
 */
function listFiles(dir: string, ext: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith(ext))
    .sort();
}

const problems: string[] = [];
let written = 0;

for (const mapping of MAPPINGS) {
  const sourceRoot = path.join(ROOT, mapping.sourceDir);
  const targetRoot = path.join(ROOT, mapping.targetDir);
  const expected = new Map<string, string>();

  for (const file of listFiles(sourceRoot, mapping.sourceExt)) {
    const sourcePath = `${mapping.sourceDir}/${file}`;
    const target = file.slice(0, -mapping.sourceExt.length) + mapping.targetExt;
    try {
      const converted = mapping.convert(
        readFileSync(path.join(sourceRoot, file), 'utf8'),
        sourcePath,
      );
      const filepath = path.join(targetRoot, target);
      const options = await resolveConfig(filepath);
      expected.set(target, await format(converted, { ...options, filepath }));
    } catch (error) {
      problems.push(error instanceof Error ? error.message : String(error));
    }
  }

  for (const [target, content] of expected) {
    const file = path.join(targetRoot, target);
    const current = existsSync(file) ? readFileSync(file, 'utf8') : undefined;
    if (current === content) continue;
    if (values.check) {
      problems.push(
        `${mapping.targetDir}/${target} is ${current === undefined ? 'missing' : 'out of date'}`,
      );
      continue;
    }
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
    written += 1;
  }

  for (const target of listFiles(targetRoot, mapping.targetExt)) {
    if (expected.has(target)) continue;
    if (values.check) {
      problems.push(`${mapping.targetDir}/${target} has no source in ${mapping.sourceDir}/`);
      continue;
    }
    rmSync(path.join(targetRoot, target));
    written += 1;
  }
}

for (const problem of problems) console.error(`::error::${problem}`);
if (problems.length > 0) {
  if (values.check) console.error('Run `pnpm ai:sync` and commit the result.');
  process.exit(1);
}
console.log(values.check ? 'AI config in sync.' : `AI config synced (${written} file(s) changed).`);
