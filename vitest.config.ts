import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'skeleton/**/*.test.ts',
      'apps/**/*.test.ts',
      'site/**/*.test.ts',
      'scripts/**/*.test.ts',
    ],
    passWithNoTests: true,
    setupFiles: ['./vitest.setup.ts'],
  },
});
