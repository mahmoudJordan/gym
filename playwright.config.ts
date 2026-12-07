import { defineConfig, devices } from '@playwright/test'

// Runs the main flow against the production build (service worker included).
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173',
    ...devices['Pixel 7'],
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run build && node server/index.js',
    env: { PORT: '4173', LIFTDAY_DB: 'test-results/e2e.sqlite' },
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
