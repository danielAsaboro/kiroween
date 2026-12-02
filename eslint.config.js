import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      'dist-site/**',
      '**/node_modules/**',
      'hackathon/**',
      'tools/**',
      'fixtures/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  prettier,
);
