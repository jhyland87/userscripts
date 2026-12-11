// PostToolUse hook: after an edit to a Cursor rule or a Claude subagent, regenerate the other
// tool's copy so both stay in step (`pnpm ai:sync`).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const input = JSON.parse(readFileSync(0, 'utf8'));
const filePath = input.tool_input?.file_path;

if (typeof filePath === 'string') {
  const relative = path.relative(root, filePath);
  if (/^\.cursor\/rules\/.*\.mdc$/.test(relative) || /^\.claude\/agents\/.*\.md$/.test(relative)) {
    try {
      execFileSync('node', ['tools/sync-ai-config.ts'], { cwd: root, stdio: 'pipe' });
    } catch (error) {
      console.error(String(error.stderr ?? error));
      process.exit(2);
    }
  }
}
