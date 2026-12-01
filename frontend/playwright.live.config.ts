import { defineConfig, devices } from '@playwright/test';

/**
 * Live-stack E2E: reuses a running Vite dev server (default 127.0.0.1:5174) so that
 * /api is proxied to the backend on 127.0.0.1:8080. No preview build is started here.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 240_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  reporter: [['list']],
  use: {
    // Reuse the locally installed Chrome instead of downloading a Playwright browser.
    channel: 'chrome',
    baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:5174',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop-1440', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
});
