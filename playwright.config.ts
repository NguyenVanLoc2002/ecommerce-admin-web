import { defineConfig } from '@playwright/test';

const port = 4384;
const fixturePort = 4386;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e',
  snapshotPathTemplate: '{testDir}/references/{arg}{ext}',
  updateSnapshots: 'none',
  outputDir: 'test-results/playwright',
  workers: 2,
  timeout: 60_000,
  reporter: process.env.CI ? [['dot'], ['github']] : 'list',
  use: {
    baseURL,
    browserName: 'chromium',
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
  },
  webServer: [{
    command: `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  }, {
    command: `npm run dev -- --host 127.0.0.1 --port ${fixturePort} --strictPort`,
    url: `http://127.0.0.1:${fixturePort}/e2e/fixtures/overlays.html`,
    reuseExistingServer: !process.env.CI,
  }],
});
