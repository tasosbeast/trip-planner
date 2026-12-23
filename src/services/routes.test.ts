import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const answer = (away = 5) => ({
  code: 'Ok', waypoints: [{ distance: 3 }, { distance: away }],
  routes: [{ distance: 1500, duration: 1200, geometry: { coordinates: [[1, 2], [1.1, 2.1]] } }],
})
const [a, b] = [{ lat: 38.71, lng: -9.13 }, { lat: 38.72, lng: -9.14 }]
const never = new AbortController().signal

beforeEach(() => { vi.resetModules(); vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

it('reads a route, and refuses one that starts far from the place', async () => {
  const { parseRoute } = await import('./routes')
  expect(parseRoute(answer())).toEqual({ km: 1.5, minutes: 20, line: [[1, 2], [1.1, 2.1]] })
  expect(parseRoute(answer(4_000_000))).toBeNull()
  expect(parseRoute({ code: 'NoRoute' })).toBeNull()
  expect(() => parseRoute({})).toThrow()
})

it('asks only for journeys that follow roads and are short enough', async () => {
  const { profileFor } = await import('./routes')
  expect(profileFor('taxi', a, b)).toBe('car')
  expect(profileFor('metro', a, b)).toBeNull()
  expect(profileFor('walk', a, { lat: 41.15, lng: -8.61 })).toBeNull()
})

it('sends one request per second, urgent ones first, and skips what is no longer needed', async () => {
  const { fetchRoute } = await import('./routes')
  const asked: string[] = []
  vi.stubGlobal('fetch', (url: string) => { asked.push(/routed-(\w+)/.exec(url)?.[1] ?? ''); return Promise.resolve(Response.json(answer())) })
  const gone = new AbortController()
  const results = [
    fetchRoute('foot', a, b, never),
    fetchRoute('bike', a, b, never),
    fetchRoute('foot', b, a, gone.signal).catch(() => 'dropped'),
    fetchRoute('car', a, b, never, true),
  ]
  gone.abort()
  await vi.advanceTimersByTimeAsync(500)
  expect(asked).toEqual(['foot'])
  await vi.advanceTimersByTimeAsync(1100)
  expect(asked).toEqual(['foot', 'car'])
  await vi.advanceTimersByTimeAsync(5000)
  expect(asked).toEqual(['foot', 'car', 'bike'])
  expect(await results[2]).toBe('dropped')
})

it('leaves a service that is down alone for a minute', async () => {
  const { fetchRoute } = await import('./routes')
  const fetch = vi.fn(() => Promise.resolve(new Response('', { status: 503 })))
  vi.stubGlobal('fetch', fetch)
  const failed = () => fetchRoute('foot', a, b, never).then(() => false, () => true)
  const results = Promise.all([failed(), failed(), failed()])
  await vi.advanceTimersByTimeAsync(5000)
  expect(await results).toEqual([true, true, true])
  expect(fetch).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(60_000)
  const later = failed()
  await vi.advanceTimersByTimeAsync(2000)
  await later
  expect(fetch).toHaveBeenCalledTimes(2)
})
