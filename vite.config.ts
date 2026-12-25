import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import type { Connect, Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import { mapLink } from './server/mapLink.ts'

// Runs inside the service worker, so it cannot use anything outside itself.
// 'maps-allowed' exists only while someone is signed in: see src/lib/offline.ts.
const onlySignedIn = {
  cacheWillUpdate: async ({ response }: { response: Response }) => (response.status === 200 && (await caches.has('maps-allowed')) ? response : null),
}

// The photo reader asks for its languages by name in one folder, so they cannot be imported like other files.
const LANGUAGES = ['eng', 'ell']
const languageFile = (code: string) => readFileSync(`node_modules/@tesseract.js-data/${code}/4.0.0_best_int/${code}.traineddata.gz`)
const photoLanguages: Plugin = {
  name: 'photo-languages',
  configureServer(server) {
    server.middlewares.use('/photo-languages', (request, response, next) => {
      const code = LANGUAGES.find((l) => request.url === `/${l}.traineddata.gz`)
      if (code) response.end(languageFile(code))
      else next()
    })
  },
  generateBundle() {
    for (const code of LANGUAGES) this.emitFile({ type: 'asset', fileName: `photo-languages/${code}.traineddata.gz`, source: languageFile(code) })
  },
}

// Online, server/worker.ts answers this.
const answerMapLinks = ({ middlewares }: { middlewares: Connect.Server }) => {
  middlewares.use('/api/map-link', (request, response) => {
    void mapLink(new Request(new URL(request.originalUrl ?? '', 'http://localhost'), { method: request.method ?? 'GET' })).then(async (answer) => {
      response.writeHead(answer.status, Object.fromEntries(answer.headers))
      response.end(await answer.text())
    })
  })
}
const mapLinks: Plugin = { name: 'map-links', configureServer: answerMapLinks, configurePreviewServer: answerMapLinks }

export default defineConfig({
  plugins: [
    react(),
    photoLanguages,
    mapLinks,
    VitePWA({
      // A new version waits until you choose it, so it never interrupts a half-filled form.
      registerType: 'prompt',
      manifest: {
        id: '/',
        name: 'Trip planner',
        short_name: 'Trips',
        description: 'Plan trips on a map, day by day, with the people you travel with.',
        lang: 'en',
        start_url: '/',
        display: 'standalone',
        background_color: '#080d24',
        theme_color: '#080d24',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,svg,png}'],
        // Reading a PDF ticket or a photo only happens while adding it, which needs a connection anyway.
        globIgnores: ['**/pdf*', '**/tesseract*', '**/worker.min*'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // Only the map is kept here. Answers with trips in them never are: see src/lib/offline.ts.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.href.startsWith('https://tiles.openfreemap.org/') && /\.pbf$|\/sprites\//.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'map-tiles', plugins: [onlySignedIn], expiration: { maxEntries: 1500, maxAgeSeconds: 30 * 86400, purgeOnQuotaError: true } },
          },
          {
            urlPattern: ({ url }) => url.href.startsWith('https://tiles.openfreemap.org/'),
            handler: 'NetworkFirst',
            options: { cacheName: 'map-style', plugins: [onlySignedIn], networkTimeoutSeconds: 5, expiration: { maxEntries: 20 } },
          },
        ],
      },
    }),
  ],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  test: { environment: 'jsdom', setupFiles: './src/test/setup.ts', include: ['{src,server}/**/*.test.{ts,tsx}'] },
})
