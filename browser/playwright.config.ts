import { defineConfig, devices } from '@playwright/test';

// The toolbar in real browsers (#4656): clicks, focus, layout, CSP and per-tab storage, which
// jsdom does not reproduce. They drive the demo, which mounts the toolbar the way the README
// says to. Vite's dev server compiles it from source, so nothing has to be built first, and
// serves React's development build, the only one where StrictMode mounts everything twice.
const PORT = Number(process.env.TOOLBAR_BROWSER_PORT || 4339);
const origin = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: '.',
  testMatch: '*.pw.ts',
  outputDir: '../test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: origin,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: `npx vite demo --port ${PORT} --strictPort`,
    cwd: '..',
    url: `${origin}/`,
    env: {
      VITE_FEATUREFLIP_TOOLBAR: 'true',
      // Nothing serves this path: fixtures.ts answers it inside the browser.
      VITE_FEATUREFLIP_BASE_URL: `${origin}/api`,
    },
    reuseExistingServer: false,
  },
});
