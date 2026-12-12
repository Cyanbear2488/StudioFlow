import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'

export default tseslint.config(
  { ignores: ['out/**', 'dist/**', 'release/**', 'node_modules/**', 'test-results/**', 'playwright-report/**'] },
  js.configs.recommended,
  { files: ['cinema/render.cjs','build/pack-cinema.cjs','scripts/*.cjs'], languageOptions: { globals: {module:'readonly',process:'readonly',__dirname:'readonly',console:'readonly',require:'readonly'} }, rules: {} },
  ...tseslint.configs.recommended,
  { files: ['cinema/render.cjs','build/pack-cinema.cjs','scripts/*.cjs'], rules: { '@typescript-eslint/no-require-imports': 'off' } },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }]
    }
  },
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      // Frontière renderer : aucun accès direct à Node, Electron ou au processus principal.
      'no-restricted-imports': ['error', { patterns: ['node:*', 'electron', '**/main/**', '**/preload/index*'] }]
    }
  }
)
