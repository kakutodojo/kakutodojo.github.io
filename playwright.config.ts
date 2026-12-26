import { defineConfig } from 'playwright/test'
import { BROWSER_LOCALES } from './e2e/support'
import { DEFAULT_LOCALE } from './src/lib/locales.js'

const DEPLOYED_BASE_URL = process.env.PLAYWRIGHT_BASE_URL
const LOCAL_BASE_URL = 'http://127.0.0.1:4173'
const CI_RETRY_COUNT = 2

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  retries: process.env.CI ? CI_RETRY_COUNT : 0,
  use: {
    baseURL: DEPLOYED_BASE_URL ?? LOCAL_BASE_URL,
    locale: BROWSER_LOCALES[DEFAULT_LOCALE],
    trace: 'on-first-retry',
  },
  webServer: DEPLOYED_BASE_URL ? undefined : {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173',
    url: LOCAL_BASE_URL,
    reuseExistingServer: !process.env.CI,
  },
})
