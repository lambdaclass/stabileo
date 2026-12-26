import { defineConfig, devices } from '@playwright/test';

/** Billing against real servers; started by scripts/billing-sandbox/fullstack/run.sh, never by CI. */
export default defineConfig({
  testDir: './e2e-fullstack',
  outputDir: './test-results/fullstack',
  workers: 1,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 20_000 },
  reporter: [['list']],
  use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, locale: 'es-AR', screenshot: 'only-on-failure' },
});
