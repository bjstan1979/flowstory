import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // Several tests start the CLI a dozen times, which takes longer than 5 s on slow machines.
    testTimeout: 30000,
  },
});
