import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  workers: 1,
  timeout: 150000,
  expect: { timeout: 15000 },
  use: {
    baseURL: 'http://localhost:4322',
    timezoneId: 'America/Los_Angeles',
    trace: 'retain-on-failure',
    viewport: { width: 1440, height: 960 },
  },
  webServer: {
    command: 'node --import tsx server/start.ts',
    url: 'http://localhost:4322/health',
    timeout: 60000,
  },
  projects: [
    { name: 'chromium' },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
})
