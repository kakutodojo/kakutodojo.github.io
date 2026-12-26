import js from '@eslint/js'
import lingui from 'eslint-plugin-lingui'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import slop from 'eslint-plugin-slop'
import sonarjs from 'eslint-plugin-sonarjs'
import unicorn from 'eslint-plugin-unicorn'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const ENGINE_FILE_GLOB = 'src/engine/**/*'
const TYPESCRIPT_EXTENSIONS = '{ts,tsx}'

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'schemas/eddienput-config.generated.d.ts', 'src/i18n/messages.generated.d.ts', 'src/data/generated', 'src/routeTree.gen.ts'] },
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
      lingui,
      slop,
      sonarjs,
      unicorn,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...lingui.configs['flat/recommended'].rules,
      'lingui/require-explicit-id': ['error', { patterns: ['^[a-z][a-zA-Z]*(\\.[a-z][a-zA-Z]*)+$'] }],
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
  {
    files: [`${ENGINE_FILE_GLOB}.${TYPESCRIPT_EXTENSIONS}`],
    ignores: [`${ENGINE_FILE_GLOB}.test.${TYPESCRIPT_EXTENSIONS}`, `${ENGINE_FILE_GLOB}.bench.${TYPESCRIPT_EXTENSIONS}`],
    rules: {
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
    },
  },
)
