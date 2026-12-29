import { defineConfig } from '@playwright/test';

// The SELF_UPDATE=1 build (installed/): npm run e2e:installed builds it first. One browser at a time.
export default defineConfig({ testDir: 'tests/installed', workers: 1, timeout: 60_000, reporter: [['list']] });
