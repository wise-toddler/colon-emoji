import { defineConfig } from '@playwright/test';

// One worker: each test owns a whole throwaway Chromium (no load on the owner's Edge, one browser at a time).
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  fullyParallel: false,
  timeout: 20_000,
  reporter: [['list']],
});
