import js from '@eslint/js';
import parser from '@typescript-eslint/parser';
import tsplugin from '@typescript-eslint/eslint-plugin';
import hooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default [
  { ignores: ['dist/**', 'node_modules/**', 'playwright-report/**', 'test-results/**'] },
  js.configs.recommended,
  { files: ['server/**/*.mjs'], languageOptions: { globals: { ...globals.node, fetch: 'readonly', URL: 'readonly' } } },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } }, globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': hooks, '@typescript-eslint': tsplugin },
    rules: {
      ...tsplugin.configs.recommended.rules,
      'no-undef': 'off',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
];
