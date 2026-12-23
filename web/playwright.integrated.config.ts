import { defineConfig, devices } from '@playwright/test';

/** Run by `scripts/privacy/integrated-e2e.sh`, which brings the backend, both sites and the database. */
export default defineConfig({
  testDir: './e2e-integrated',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  reporter: [['list']],
  use: { actionTimeout: 15_000, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  outputDir: process.env.INTEGRATED_OUTPUT ?? './test-results-integrated',
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
