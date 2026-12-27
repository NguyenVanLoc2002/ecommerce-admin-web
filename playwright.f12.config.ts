import { defineConfig } from '@playwright/test';

const port = 4391;
const baseURL = `http://127.0.0.1:${port}`;

// This separate suite is run on an ephemeral QA build with
// VITE_ENABLE_LOYALTY_PILOT=true; production and native CI defaults are untouched.
export default defineConfig({
  testDir: './e2e-f12',
  outputDir: 'test-results/f12-playwright',
  timeout: 60_000,
  workers: 2,
  reporter: [['list'], ['junit', { outputFile: 'test-results/f12-playwright/junit.xml' }]],
  use: {
    baseURL,
    browserName: 'chromium',
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
  },
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
