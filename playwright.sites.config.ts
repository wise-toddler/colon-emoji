import { defineConfig } from '@playwright/test';

// Opt-in real-site smoke (needs network): npm run sites. One throwaway Chromium at a time.
export default defineConfig({ testDir: 'tests/sites', workers: 1, retries: 0, reporter: [['list']] });
