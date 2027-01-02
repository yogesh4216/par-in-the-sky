import { defineConfig, devices } from '@playwright/test';

const viewport = { width: 1280, height: 760 };
/** Everything runs in Chromium. `BROWSERS=all` repeats what matters in the engines of Firefox and Safari. */
const others = [
  { name: 'firefox', grep: /@everywhere/, use: { ...devices['Desktop Firefox'], viewport } },
  { name: 'webkit', grep: /@everywhere/, use: { ...devices['Desktop Safari'], viewport } },
];

/** Browser tests on the finished page. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 150_000,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: 'http://127.0.0.1:4173/' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport } }, ...(process.env.BROWSERS === 'all' ? others : [])],
  // Every run builds the page first, so nobody tests an old page after a change.
  // It never takes a server that is already there: that one could show the page of another folder.
  // And it lets its own server say goodbye, or the next run may not start.
  webServer: { command: 'npx vite build && npx vite preview --port 4173 --host 127.0.0.1', url: 'http://127.0.0.1:4173/', reuseExistingServer: false, gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 } },
});
