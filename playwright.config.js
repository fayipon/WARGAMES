import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  use: { baseURL: 'http://127.0.0.1:8787', channel: process.env.CHROME_CHANNEL || undefined },
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:8787/',
    reuseExistingServer: !process.env.CI,
    timeout: 90000,
  },
})
