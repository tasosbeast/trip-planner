import { afterEach, expect, it, vi } from 'vitest'
import { mapLink } from './mapLink'

const ask = (path: string) => mapLink(new Request(`https://app.test/api/map-link?path=${encodeURIComponent(path)}`))
const google = (status: number, location?: string) => {
  const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response(null, { status, headers: location ? { location } : {} })))
  vi.stubGlobal('fetch', fetch)
  return fetch
}
afterEach(() => vi.unstubAllGlobals())

it('says where a short link leads', async () => {
  const fetch = google(302, 'https://maps.google.com?q=Rakeru')
  const response = await ask('uMZJZxdWNGg1Ci7f7')
  expect(await response.json()).toEqual({ url: 'https://maps.google.com/?q=Rakeru' })
  expect(fetch.mock.calls[0]?.[0]).toBe('https://maps.app.goo.gl/uMZJZxdWNGg1Ci7f7')
  await ask('maps/uMZJZxdWNGg1Ci7f7')
  expect(fetch.mock.calls[1]?.[0]).toBe('https://goo.gl/maps/uMZJZxdWNGg1Ci7f7')
})

it('opens nothing but short links of Google Maps', async () => {
  const fetch = google(302, 'https://maps.google.com?q=X')
  for (const path of ['', '../admin', 'https://example.com', 'abcde/../../x', 'abcde?x=1', 'abcde@evil.example']) {
    expect((await ask(path)).status).toBe(400)
  }
  expect(fetch).not.toHaveBeenCalled()
})

it('passes on only addresses of Google Maps', async () => {
  google(302, 'https://evil.example/maps')
  expect((await ask('uMZJZxdWNGg1Ci7f7')).status).toBe(502)
  google(404)
  expect((await ask('uMZJZxdWNGg1Ci7f7')).status).toBe(404)
})
