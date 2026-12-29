import { defineConfig, devices } from '@playwright/test';

/** Browser tests on the finished build. `npm run e2e` builds first. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 150_000,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4173/', viewport: { width: 1280, height: 760 } },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 760 } } }],
  webServer: { command: 'npx vite preview --port 4173 --host 127.0.0.1', url: 'http://127.0.0.1:4173/', reuseExistingServer: !process.env.CI },
});
