import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    exclude: ['cli/**', 'node_modules/**'],
    setupFiles: ['./vitest.setup.ts'],
    alias: {
      'react-native': './src/__mocks__/react-native.ts',
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'cli/',
        '**/*.config.{js,ts}',
        '**/types/**',
        '**/*.d.ts',
      ],
    },
  },
});
