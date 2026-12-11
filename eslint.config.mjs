// @ts-check
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

/** Environment variables must be read as static members, and only in config modules. */
const envAccessRules = {
  'no-restricted-syntax': [
    'error',
    {
      selector:
        "MemberExpression[computed=true][object.type='MemberExpression'][object.object.name='process'][object.property.name='env']",
      message:
        'Read environment variables as static members (process.env.EXPO_PUBLIC_X); Expo does not inline computed access.',
    },
    {
      selector:
        "VariableDeclarator[id.type='ObjectPattern'][init.type='MemberExpression'][init.object.name='process'][init.property.name='env']",
      message: 'Do not destructure process.env; Expo inlines only static member access.',
    },
    {
      selector:
        "SpreadElement[argument.type='MemberExpression'][argument.object.name='process'][argument.property.name='env']",
      message: 'Do not spread process.env; Expo inlines only static member access.',
    },
  ],
};

const noEnvOutsideConfig = {
  'no-restricted-properties': [
    'error',
    {
      object: 'process',
      property: 'env',
      message:
        'Read environment variables only in src/core/config or a feature config.ts, then import the validated value.',
    },
  ],
};

/** @param {string[]} patterns @param {string} message */
const restrictImports = (patterns, message) => ({
  'no-restricted-imports': ['error', { patterns: [{ group: patterns, message }] }],
});

export default defineConfig(
  globalIgnores(['node_modules/', 'android/', 'ios/', 'coverage/', '.expo/', 'dist/']),
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...envAccessRules,
      ...noEnvOutsideConfig,
      'no-console': 'error',
    },
  },
  {
    // Config modules are the only readers of process.env.
    files: ['src/core/config/**/*.ts', 'src/features/*/config.ts'],
    rules: { 'no-restricted-properties': 'off' },
  },
  {
    files: ['src/core/errors/logger.ts'],
    rules: { 'no-console': 'off' },
  },
  // Layer boundaries (ADR-0005): app -> features -> core.
  {
    files: ['src/core/**/*.{ts,tsx}'],
    rules: restrictImports(
      ['@/features/*', '@/app/*', '**/features/**', '**/app/**'],
      'core must not import features or the composition root.',
    ),
  },
  {
    files: ['src/features/**/*.{ts,tsx}'],
    rules: restrictImports(
      ['@/app/*', '**/app/**', '@/features/*/*'],
      'Features import core, never the composition root; other features only through their public index.',
    ),
  },
  {
    files: ['src/app/**/*.{ts,tsx}'],
    rules: restrictImports(
      ['@/features/*/*'],
      'Import a feature only through its public index (src/features/<name>/index.ts).',
    ),
  },
  {
    files: ['**/*.test.{ts,tsx}', 'src/test-utils/**', 'jest.setup.ts'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/require-await': 'off',
      // expect(mock.method) is the normal Jest idiom, not an unbound call.
      '@typescript-eslint/unbound-method': 'off',
      // Tests run in Node.js, where process.env is read directly.
      'no-restricted-properties': 'off',
      'no-restricted-syntax': 'off',
      'no-restricted-imports': 'off',
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        module: 'writable',
        require: 'readonly',
        __dirname: 'readonly',
        URL: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        Buffer: 'readonly',
        fetch: 'readonly',
        AbortController: 'readonly',
        setImmediate: 'readonly',
      },
    },
  },
  prettier,
);
