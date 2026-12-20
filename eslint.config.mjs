import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  { ignores: ['**/*.cjs', 'dist/**', 'coverage/**', 'src/generated/**', 'node_modules/**'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ['**/*.ts'], languageOptions: { parserOptions: { ecmaVersion: 2022 } } },
  { files: ['**/*.{ts,tsx}'], rules: { 'no-undef': 'off' } },
  prettier,
);
