import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  // Uses the Edge that comes with Windows, so no separate browser download is needed.
  use: { baseURL: 'http://localhost:5173', channel: 'msedge', trace: 'retain-on-failure', actionTimeout: 10_000 },
  webServer: [
    { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
    // Opening without a connection works only in the built app.
    { command: 'npx vite build --logLevel warn && npx vite preview', url: 'http://localhost:4173', reuseExistingServer: false },
  ],
  timeout: 30_000,
  fullyParallel: true,
  workers: 3,
})
