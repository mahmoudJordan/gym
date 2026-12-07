import { defineConfig, devices } from '@playwright/test'

// Smoke check against the deployed app: LIVE_URL=https://ma7moud.net/gym/ npx playwright test --config playwright.live.config.ts
export default defineConfig({
  testDir: './tests/live',
  timeout: 60_000,
  reporter: 'list',
  use: {
    baseURL: process.env.LIVE_URL || 'https://ma7moud.net/gym/',
    ...devices['Pixel 7'],
  },
})
