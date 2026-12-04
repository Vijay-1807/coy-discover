import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './test',
  testMatch: '*.spec.mjs',
  workers: 1,
  use: { channel: process.env.COY_BROWSER_CHANNEL },
});
