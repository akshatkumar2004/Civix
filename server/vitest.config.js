import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    hookTimeout: 180000,
    testTimeout: 30000,
    include: ['src/tests/**/*.test.js'],
  },
});
