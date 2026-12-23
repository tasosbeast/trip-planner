import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  // Uses the Edge that comes with Windows, so no separate browser download is needed.
  use: { baseURL: 'http://localhost:5173', channel: 'msedge', trace: 'retain-on-failure' },
  webServer: { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
  timeout: 30_000,
  fullyParallel: true,
  workers: 3,
})
