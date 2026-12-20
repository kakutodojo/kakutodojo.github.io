import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import slop from 'eslint-plugin-slop'
import sonarjs from 'eslint-plugin-sonarjs'
import unicorn from 'eslint-plugin-unicorn'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'schemas/eddienput-config.generated.d.ts', 'src/data/generated', 'src/routeTree.gen.ts'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      slop,
      sonarjs,
      unicorn,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-hooks/set-state-in-effect': 'off',
      'react-refresh/only-export-components': 'off',
      'slop/max-comment-length': 'error',
      'slop/no-chained-type-assertions': 'error',
      'slop/no-jargon': 'error',
      'slop/no-static-only-class': 'error',
      'slop/no-trivial-functions': ['error', { minimumReferences: 2 }],
      'slop/no-trivial-type-aliases': 'error',
      'sonarjs/no-nested-conditional': 'error',
      'sonarjs/no-duplicate-string': ['error', { threshold: 3, ignoreStrings: '' }],
      'unicorn/no-array-callback-reference': 'error',
      'no-magic-numbers': ['error', { ignore: [-1, 0, 1], ignoreArrayIndexes: false, ignoreDefaultValues: true }],
    },
  },
  {
    files: ['**/*.test.{ts,tsx}', 'e2e/**/*.{ts,tsx}'],
    rules: {
      'no-magic-numbers': 'off',
      'slop/no-chained-type-assertions': 'off',
      'sonarjs/no-duplicate-string': 'off',
    },
  },
)
