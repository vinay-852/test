import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@approveit/shared': new URL('../packages/shared/src/index.ts', import.meta.url).pathname },
  },
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    hookTimeout: 120_000,
    testTimeout: 20_000,
    coverage: { provider: 'v8', include: ['src/**/*.ts'], exclude: ['src/**/*.routes.ts'] },
  },
});
