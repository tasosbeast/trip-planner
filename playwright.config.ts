import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  // Uses the Edge that comes with Windows, so no separate browser download is needed.
  use: { baseURL: 'http://localhost:5173', channel: 'msedge', trace: 'retain-on-failure', actionTimeout: 10_000,
    // Everyone in the tests has been shown around already. walkthrough.spec.ts starts without this.
    storageState: { cookies: [], origins: ['http://localhost:5173', 'http://localhost:4173'].map((origin) => ({ origin, localStorage: [{ name: 'walkthrough', value: 'seen' }] })) },
    // Tests must not load the free services for routes, timetables, opening hours and weather. Those about them answer in its place.
    launchOptions: { args: ['--host-resolver-rules=MAP routing.openstreetmap.de 127.0.0.1:9, MAP api.transitous.org 127.0.0.1:9, MAP nominatim.openstreetmap.org 127.0.0.1:9, MAP *.open-meteo.com 127.0.0.1:9'] } },
  webServer: [
    { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
    // Opening without a connection works only in the built app.
    { command: 'npx vite build --logLevel warn && npx vite preview', url: 'http://localhost:4173', reuseExistingServer: false },
  ],
  timeout: 30_000,
  fullyParallel: true,
  workers: 3,
})
