import { defineConfig } from '@playwright/test';

const baseURL = process.env.PMO_TEST_BASE_URL || 'http://localhost:4175';
export default defineConfig({
  testDir: './tests/browser',
  timeout: 45000,
  workers: 2,
  use: { baseURL, viewport: { width: 1440, height: 960 }, launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
  webServer: process.env.PMO_TEST_BASE_URL ? undefined : { command: 'npm run preview -- --port 4175', url: baseURL, reuseExistingServer: true, timeout: 30000 },
});