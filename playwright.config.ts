import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright config for the Contract Importer frontend.
 *
 * Serves the static index.html on port 3000 with http-server, then runs smoke
 * tests against it. All backend calls are intercepted (route.fulfill) so the
 * real backend is not required — we only verify wizard flow / UI wiring.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'npx --yes http-server -p 3000 -c-1 -s .',
    port: 3000,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
