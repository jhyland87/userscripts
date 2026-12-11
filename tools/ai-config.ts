/**
 * Converts AI-assistant config between Cursor and Claude Code formats, so each kind of file has
 * exactly one hand-edited source:
 *
 * - Rules: `.cursor/rules/**\/*.mdc` (source) → `.claude/rules/**\/*.md` (generated).
 * - Subagents: `.claude/agents/*.md` (source) → `.cursor/agents/*.md` (generated). Cursor also
 *   reads `.claude/agents/`, but a same-named `.cursor/agents/` file takes precedence there.
 * - Skills: `.claude/skills/` only. Both tools read it natively, so nothing is generated.
 * @module
 */

/** Parsed frontmatter: scalar strings, booleans, or string lists. */
export type Frontmatter = Record<string, string | boolean | string[]>;

/** A markdown file split into frontmatter and body. */
export interface ParsedDoc {
  readonly frontmatter: Frontmatter;
  readonly body: string;
}

/** Cursor model to use for each Claude Code model tier. `inherit` = the chat's current model. */
export const CURSOR_MODEL_FOR: Readonly<Record<string, string>> = {
  haiku: 'composer-2',
  sonnet: 'inherit',
  opus: 'inherit',
  inherit: 'inherit',
};

/** Claude tools that change files; an agent without any of them is read-only in Cursor. */
const WRITE_TOOLS = ['Write', 'Edit', 'MultiEdit', 'NotebookEdit'];

/**
 * Strip one pair of matching surrounding quotes.
 * @param value - Raw YAML scalar.
 * @returns The unquoted value.
 */
function unquote(value: string): string {
  const trimmed = value.trim();
  const match = /^(['"])(.*)\1$/.exec(trimmed);
  if (!match) return trimmed;
  const inner = match[2] ?? '';
  // YAML escapes a single quote inside single quotes by doubling it.
  return match[1] === "'" ? inner.replaceAll("''", "'") : inner;
}

/**
 * Parse the small YAML subset used in these files: `key: value`, `key: true|false`, and
 * `key:` followed by `  - item` lines.
 * @param text - Full file text.
 * @returns Frontmatter and body (body is the whole text when there is no frontmatter).
 * @example
 * ```typescript
 * parseDoc('---\nalwaysApply: true\n---\n# Body');
 * // { frontmatter: { alwaysApply: true }, body: '# Body' }
 * ```
 */
export function parseDoc(text: string): ParsedDoc {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!match) return { frontmatter: {}, body: text };
  const frontmatter: Frontmatter = {};
  let listKey: string | undefined;
  for (const line of (match[1] ?? '').split(/\r?\n/)) {
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (item && listKey) {
      const list = frontmatter[listKey];
      if (Array.isArray(list)) list.push(unquote(item[1] ?? ''));
      continue;
    }
    const pair = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (!pair?.[1]) continue;
    const [, key, raw = ''] = pair;
    listKey = undefined;
    if (raw === '') {
      frontmatter[key] = [];
      listKey = key;
    } else if (raw === 'true' || raw === 'false') {
      frontmatter[key] = raw === 'true';
    } else {
      frontmatter[key] = unquote(raw);
    }
  }
  return { frontmatter, body: (match[2] ?? '').replace(/^\r?\n/, '') };
}

/**
 * Serialize frontmatter and body back to markdown. Strings are single-quoted when YAML would
 * otherwise misread them (leading `*`, `:` or `#`, …).
 * @param doc - Frontmatter and body.
 * @returns File text.
 */
export function stringifyDoc(doc: ParsedDoc): string {
  const quote = (value: string): string =>
    /^[\w./@()[\] ,-]*$/.test(value) && !/^[\s-]/.test(value) && !value.includes(': ')
      ? value
      : `'${value.replaceAll("'", "''")}'`;
  const lines = Object.entries(doc.frontmatter).flatMap(([key, value]) => {
    if (Array.isArray(value)) return [`${key}:`, ...value.map((item) => `  - ${quote(item)}`)];
    if (typeof value === 'boolean') return [`${key}: ${String(value)}`];
    return [`${key}: ${quote(value)}`];
  });
  const front = lines.length > 0 ? `---\n${lines.join('\n')}\n---\n\n` : '';
  return `${front}${doc.body.trimEnd()}\n`;
}

/**
 * Split Cursor's comma-separated `globs` (or a YAML list) into patterns.
 * @param value - The `globs` value.
 * @returns Trimmed, non-empty patterns.
 */
function splitGlobs(value: Frontmatter[string] | undefined): string[] {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return [];
  return value
    .split(',')
    .map((glob) => glob.trim())
    .filter(Boolean);
}

/**
 * Convert a Cursor rule (`.mdc`) into a Claude Code rule (`.md`).
 *
 * "Always Apply" rules become Claude rules without `paths` (always loaded); "Apply to Specific
 * Files" rules get `paths` from their `globs`. Cursor's description-only and manual rules have
 * no Claude equivalent, so they are rejected — make those skills instead.
 * @param source - The `.mdc` text.
 * @param sourcePath - Repo-relative source path, for the generated-file notice.
 * @returns The Claude rule text.
 * @throws Error for a rule type Claude Code can't express.
 * @example
 * ```typescript
 * cursorRuleToClaude('---\nglobs: lib/**\nalwaysApply: false\n---\n# Lib', '.cursor/rules/lib.mdc');
 * // "---\npaths:\n  - 'lib/**'\n---\n\n<!-- Generated … -->\n\n# Lib\n"
 * ```
 */
export function cursorRuleToClaude(source: string, sourcePath: string): string {
  const { frontmatter, body } = parseDoc(source);
  const globs = splitGlobs(frontmatter.globs);
  const always = frontmatter.alwaysApply === true;
  if (!always && globs.length === 0) {
    throw new Error(
      `${sourcePath}: only "Always Apply" (alwaysApply: true) and "Apply to Specific Files" ` +
        '(globs) rules can be shared with Claude Code; make on-demand guidance a skill instead',
    );
  }
  const notice = `<!-- Generated from ${sourcePath} by \`pnpm ai:sync\`. Edit the source, not this file. -->`;
  return stringifyDoc({
    frontmatter: always ? {} : { paths: globs },
    body: `${notice}\n\n${body}`,
  });
}

/**
 * Convert a Claude Code subagent into a Cursor subagent: maps the model tier through
 * {@link CURSOR_MODEL_FOR} and marks agents without write tools `readonly`.
 * @param source - The Claude agent file text.
 * @param sourcePath - Repo-relative source path, for the generated-file notice.
 * @returns The Cursor agent text.
 * @throws Error when `name` or `description` is missing.
 * @example
 * ```typescript
 * claudeAgentToCursor('---\nname: r\ndescription: d\ntools: Read, Grep\nmodel: haiku\n---\nBody', 'x.md');
 * // "---\nname: r\ndescription: d\nmodel: composer-2\nreadonly: true\n---\n\n<!-- … -->\n\nBody\n"
 * ```
 */
export function claudeAgentToCursor(source: string, sourcePath: string): string {
  const { frontmatter, body } = parseDoc(source);
  const { name, description } = frontmatter;
  if (typeof name !== 'string' || typeof description !== 'string') {
    throw new Error(`${sourcePath}: subagents need a name and a description`);
  }
  const tier = typeof frontmatter.model === 'string' ? frontmatter.model : 'inherit';
  const tools = splitGlobs(frontmatter.tools);
  const readonly = tools.length > 0 && !tools.some((tool) => WRITE_TOOLS.includes(tool));
  const notice = `<!-- Generated from ${sourcePath} by \`pnpm ai:sync\`. Edit the source, not this file. -->`;
  return stringifyDoc({
    frontmatter: {
      name,
      description,
      model: CURSOR_MODEL_FOR[tier] ?? 'inherit',
      ...(readonly && { readonly: true }),
    },
    body: `${notice}\n\n${body}`,
  });
}
