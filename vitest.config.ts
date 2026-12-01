import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'json-summary'],
      include: ['src/engine/**/*.ts', 'src/games/**/*.ts'],
      exclude: ['src/engine/types.ts', 'src/engine/audio.ts', 'src/games/starCatch.ts'],
      thresholds: {
        lines: 85,
        statements: 85,
        functions: 90,
      },
    },
  },
});
