import { defineConfig, devices } from '@playwright/test'

/**
 * One smoke test (T17) against the production build, served under the GitHub Pages base path.
 * Uses the installed Google Chrome (GitHub's Ubuntu runners have it), so no browser download.
 */
export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]] : 'list',
  use: {
    ...devices['Pixel 7'],
    channel: 'chrome',
    baseURL: 'http://localhost:4173/xcwax/',
    locale: 'en-GB',
    timezoneId: 'Europe/Vienna',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run preview:pages',
    url: 'http://localhost:4173/xcwax/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
