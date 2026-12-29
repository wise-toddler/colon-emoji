import { defineConfig } from '@playwright/test';

// Store images from our own demo page (npm run store:shots). One headless browser at a time.
export default defineConfig({ testDir: 'store', workers: 1, timeout: 60_000, reporter: [['list']] });
