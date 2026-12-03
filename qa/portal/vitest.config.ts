import { defineConfig } from 'vitest/config';

// One shared Firestore emulator: test files must run one at a time.
export default defineConfig({
  test: {
    include: ['firebase/tests/**/*.test.ts', 'contract/test/**/*.test.ts', 'scripts/test/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
