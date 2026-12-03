import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

const junitReport = process.env.CI_JUNIT_REPORT;

export default defineConfig({
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: [],
    reporters: junitReport
      ? ['default', ['junit', { includeConsoleOutput: false }]]
      : ['default'],
    outputFile: junitReport,
    include: ['src/**/*.test.{ts,tsx}'],
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
});
