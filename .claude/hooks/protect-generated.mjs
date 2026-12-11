// PreToolUse hook: block edits to generated files, with a pointer to the right command.
import { readFileSync } from 'node:fs';
import path from 'node:path';

const GENERATED = [
  [/(^|\/)dist\//, 'build output; regenerate with `pnpm build` or `pnpm build:pkg <name>`'],
  [/^release-manifest\.json$/, 'written by `pnpm release`'],
  [/^pnpm-lock\.yaml$/, 'written by `pnpm install`'],
  [/^\.claude\/rules\//, 'generated from `.cursor/rules/**/*.mdc`; edit that, then `pnpm ai:sync`'],
  [/^\.cursor\/agents\//, 'generated from `.claude/agents/*.md`; edit that, then `pnpm ai:sync`'],
];

const input = JSON.parse(readFileSync(0, 'utf8'));
const filePath = input.tool_input?.file_path;

if (typeof filePath === 'string') {
  const relative = path.relative(process.env.CLAUDE_PROJECT_DIR ?? process.cwd(), filePath);
  const match = GENERATED.find(([pattern]) => pattern.test(relative));
  if (match) {
    console.error(`${relative} is generated — do not hand-edit it: ${match[1]}.`);
    process.exit(2);
  }
}
