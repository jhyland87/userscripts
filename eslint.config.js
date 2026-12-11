import js from '@eslint/js';
import tsdoc from 'eslint-plugin-tsdoc';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const TEST_FILES = [
  '**/__tests__/**',
  '**/test/**',
  '**/testing/**',
  '**/*.test.ts',
  '**/vitest.config.ts',
  '**/vitest.shared.ts',
];

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/coverage/**', '**/node_modules/**', '**/dev/**', '**/*.userscript.js'],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.ts'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser },
    },
    plugins: { tsdoc },
    rules: {
      'tsdoc/syntax': 'error',
      'prefer-const': ['error', { ignoreReadBeforeAssign: true }],
      'no-console': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/consistent-type-assertions': [
        'error',
        { assertionStyle: 'never' },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-unused-expressions': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ExportDefaultDeclaration',
          message: 'Use named exports; never `export default` in a .ts module.',
        },
        {
          selector: 'TSEnumDeclaration[const=true]',
          message: '`const enum` is disallowed.',
        },
        {
          selector: 'ClassBody > PropertyDefinition > PrivateIdentifier',
          message: 'Use the `private` keyword, not `#private` fields.',
        },
      ],
      '@typescript-eslint/naming-convention': [
        'error',
        { selector: 'parameter', format: ['camelCase'], leadingUnderscore: 'allow' },
        { selector: 'class', format: ['PascalCase'] },
        { selector: 'typeLike', format: ['PascalCase'] },
        { selector: 'function', format: ['camelCase'] },
        // Userscript-manager globals such as GM_log / GM_info keep their real names.
        { selector: 'variable', filter: { regex: '^GM_', match: true }, format: null },
        {
          selector: 'variable',
          format: ['camelCase', 'PascalCase', 'UPPER_CASE'],
          leadingUnderscore: 'allow',
        },
      ],
    },
  },
  {
    // Vite configs and the release tooling run in Node and are allowed a default export
    // (Vite/Vitest require one) and console output.
    files: ['**/vite.config.ts', '**/vitest.config.ts', 'tools/**/*.ts'],
    languageOptions: { globals: { ...globals.node } },
    rules: {
      'no-console': 'off',
      'no-restricted-syntax': 'off',
    },
  },
  {
    files: TEST_FILES,
    languageOptions: { globals: { ...globals.node } },
    rules: {
      'no-console': 'off',
      'tsdoc/syntax': 'off',
      '@typescript-eslint/naming-convention': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/consistent-type-assertions': 'off',
      'no-restricted-syntax': 'off',
    },
  },
  {
    // The logger is the one place allowed to write to the console.
    files: ['lib/src/log.ts'],
    rules: { 'no-console': 'off' },
  },
);
