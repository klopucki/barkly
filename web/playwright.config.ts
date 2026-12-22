import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: process.env['BARKLY_E2E_URL'] ?? 'http://127.0.0.1:4200',
    ...devices['Desktop Chrome'],
    trace: 'retain-on-failure',
  },
});
