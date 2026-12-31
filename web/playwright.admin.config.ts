import { defineConfig, devices } from '@playwright/test';

/**
 * The admin site is a separate build that the product's E2E server does not serve. Its specs run
 * against its own Vite server with the API answered in the test, so they need no backend.
 * `ADMIN_E2E_PORT` overrides the port when another checkout uses it.
 */
const PORT = Number(process.env.ADMIN_E2E_PORT ?? 4198);
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './e2e-admin',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : [['list']],
  use: { baseURL: BASE_URL, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npx vite --port ${PORT} --strictPort --host 127.0.0.1`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { VITE_APP_TYPE: 'admin', VITE_API_URL: BASE_URL, INST: '0' },
  },
});
