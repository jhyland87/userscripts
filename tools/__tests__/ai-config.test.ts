import { describe, expect, it } from 'vitest';
import { claudeAgentToCursor, cursorRuleToClaude, parseDoc, stringifyDoc } from '../ai-config.ts';

describe('parseDoc', () => {
  it('reads scalars, booleans, quoted values and lists', () => {
    const doc = parseDoc(
      "---\nname: x\nalwaysApply: false\ndescription: 'it''s: quoted'\npaths:\n  - 'a/**'\n  - b\n---\n\n# Body\n",
    );
    expect(doc.frontmatter).toEqual({
      name: 'x',
      alwaysApply: false,
      description: "it's: quoted",
      paths: ['a/**', 'b'],
    });
    expect(doc.body).toBe('# Body\n');
  });

  it('returns the whole text as body without frontmatter', () => {
    expect(parseDoc('# Just text')).toEqual({ frontmatter: {}, body: '# Just text' });
  });

  it('round-trips through stringifyDoc', () => {
    const text = stringifyDoc({ frontmatter: { paths: ['lib/**', '**/*.ts'] }, body: '# Hi' });
    expect(parseDoc(text).frontmatter).toEqual({ paths: ['lib/**', '**/*.ts'] });
  });
});

describe('cursorRuleToClaude', () => {
  it('turns globs into a paths list', () => {
    const out = cursorRuleToClaude(
      '---\ndescription: d\nglobs: lib/**, **/*.ts\nalwaysApply: false\n---\n# Lib\n',
      '.cursor/rules/lib.mdc',
    );
    expect(parseDoc(out).frontmatter).toEqual({ paths: ['lib/**', '**/*.ts'] });
    expect(out).toContain('Generated from .cursor/rules/lib.mdc');
    expect(out).toContain('# Lib');
  });

  it('drops paths for always-apply rules', () => {
    const out = cursorRuleToClaude('---\nalwaysApply: true\n---\n# Core', 'core.mdc');
    expect(out.startsWith('<!-- Generated')).toBe(true);
  });

  it.each([
    ['description-only', '---\ndescription: d\nalwaysApply: false\n---\nx'],
    ['manual', '---\nalwaysApply: false\n---\nx'],
  ])('rejects %s rules', (_type, source) => {
    expect(() => cursorRuleToClaude(source, 'r.mdc')).toThrow(/make on-demand guidance a skill/);
  });
});

describe('claudeAgentToCursor', () => {
  it.each([
    ['Read, Grep, Bash', 'haiku', 'composer-2', true],
    ['Read, Write, Edit', 'sonnet', 'inherit', undefined],
    ['Read', undefined, 'inherit', true],
  ])('tools %s, model %s → %s, readonly %s', (tools, model, cursorModel, readonly) => {
    const source = `---\nname: a\ndescription: d\ntools: ${tools}\n${model ? `model: ${model}\n` : ''}---\nBody`;
    const { frontmatter, body } = parseDoc(claudeAgentToCursor(source, 'a.md'));
    expect(frontmatter.model).toBe(cursorModel);
    expect(frontmatter.readonly).toBe(readonly);
    expect(frontmatter.tools).toBeUndefined();
    expect(body).toContain('Body');
  });

  it('requires a name and description', () => {
    expect(() => claudeAgentToCursor('---\nname: a\n---\nx', 'a.md')).toThrow(
      /name and a description/,
    );
  });
});
