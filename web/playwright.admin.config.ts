import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const HOST = '127.0.0.1';
const PORT = Number(process.env.E2E_ADMIN_PORT ?? 4190);
const PREBUILT = process.env.E2E_PREBUILT === '1';

if (PREBUILT && !existsSync(resolve(import.meta.dirname, 'dist-admin/admin.html'))) {
  throw new Error('E2E_PREBUILT=1 but dist-admin is missing: run `make admin.build` first');
}

const serve = `VITE_APP_TYPE=admin npx vite preview --port ${PORT} --host ${HOST} --strictPort`;

/** The admin site as it is deployed, with every answer of its API simulated by the test. */
export default defineConfig({
  testDir: './e2e-admin',
  outputDir: './e2e-admin/.artifacts',
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  captureGitInfo: { diff: false },
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://${HOST}:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    timezoneId: 'America/Argentina/Buenos_Aires',
    locale: 'es-AR',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], colorScheme: 'dark' } },
    { name: 'phone', use: { ...devices['Pixel 7'], colorScheme: 'light' } },
  ],
  webServer: {
    command: PREBUILT ? serve : `npm run build:admin && ${serve}`,
    url: `http://${HOST}:${PORT}`,
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
