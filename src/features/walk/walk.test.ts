import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Coords } from '../../lib/types'
import type { WalkRoute } from '../../services/walk'
import { formatMetres, headingOn, minutesLeft, nextTurns, progressOn, splitAt, turnText } from './progress'
import type { Walk } from './startWalk'

const M = 1 / 111_195
/** A place so many metres east and north of 0, 0. */
const at = (x: number, y: number): Coords => ({ lng: x * M, lat: y * M })

/** North 200 m, right 100 m, and back south 200 m beside it. */
const route: WalkRoute = {
  metres: 500, minutes: 7, startName: 'North Street',
  line: [at(0, 0), at(0, 200), at(100, 200), at(100, 0)], along: [0, 200, 300, 500],
  turns: [{ at: 200, kind: 'right', name: 'Top Street' }, { at: 300, kind: 'right', name: '' }],
}

it('finds your place on the way', () => {
  const progress = progressOn(route, at(8, 50))
  expect(progress.along).toBeCloseTo(50, 0)
  expect(progress.off).toBeCloseTo(8, 0)
  expect(headingOn(route, progress)).toBeCloseTo(0, 0)
  // Right before the turn it still points the old way, and after it the new one.
  expect(headingOn(route, progressOn(route, at(0, 190), 185))).toBeCloseTo(0, 0)
  expect(headingOn(route, progressOn(route, at(10, 200), 205))).toBeCloseTo(90, 0)
  const { behind, ahead } = splitAt(route, progress)
  expect(behind).toHaveLength(2)
  expect(ahead).toHaveLength(4)
})

it('stays with the way you are on where two parts of it are close', () => {
  const there: WalkRoute = { ...route, line: [at(0, 0), at(0, 200), at(6, 200), at(6, 0)], along: [0, 200, 206, 406], metres: 406 }
  expect(progressOn(there, at(4, 100), 95).along).toBeCloseTo(100, 0)
  expect(progressOn(there, at(2, 100), 300).along).toBeCloseTo(306, 0)
})

it('tells the next turn until you have made it, and one right after', () => {
  expect(nextTurns(route, 50)).toMatchObject({ metres: 150, turn: { name: 'Top Street' }, then: null })
  expect(nextTurns(route, 204)?.metres).toBe(0)
  expect(nextTurns(route, 210)).toMatchObject({ metres: 90, turn: { name: '' } })
  expect(nextTurns(route, 400)).toBeNull()
  const close = { ...route, turns: [{ at: 200, kind: 'right' as const, name: 'A' }, { at: 225, kind: 'left' as const, name: 'B' }] }
  expect(nextTurns(close, 100)?.then?.name).toBe('B')
  expect(turnText({ at: 0, kind: 'slight-left', name: 'Rua Augusta' })).toBe('Bear left onto Rua Augusta')
  expect(turnText({ at: 0, kind: 'back', name: '' })).toBe('Turn back')
})

it('rounds what is left to what is useful', () => {
  expect(minutesLeft(route, 0)).toBe(7)
  expect(minutesLeft(route, 499)).toBe(1)
  expect([4, 47, 130, 960, 2340].map(formatMetres)).toEqual(['10 m', '50 m', '150 m', '1.0 km', '2.3 km'])
})

const service = vi.hoisted(() => ({ fetchWalk: vi.fn<(from: unknown, to: unknown, signal: AbortSignal) => Promise<unknown>>() }))
vi.mock('../../services/walk', () => service)

/** A phone whose position the test decides. */
function phone() {
  let tell: PositionCallback = () => {}
  let fail: PositionErrorCallback = () => {}
  const clearWatch = vi.fn()
  vi.stubGlobal('navigator', { geolocation: {
    watchPosition: (ok: PositionCallback, bad: PositionErrorCallback) => { tell = ok; fail = bad; return 7 }, clearWatch,
  } })
  return {
    clearWatch,
    goTo: async ({ lat, lng }: Coords, accuracy = 8) => {
      tell({ coords: { latitude: lat, longitude: lng, accuracy } } as GeolocationPosition)
      await vi.advanceTimersByTimeAsync(0)
    },
    refuse: () => fail({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError),
  }
}

async function begin() {
  const { startWalk } = await import('./startWalk')
  const seen: Walk[] = []
  const stop = startWalk(at(100, 0), (walk) => seen.push(walk))
  return { stop, now: () => seen.at(-1) }
}

beforeEach(() => { vi.useFakeTimers(); service.fetchWalk.mockReset().mockResolvedValue(route) })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

it('walks you there and then stops looking where you are', async () => {
  const { goTo, clearWatch } = phone()
  const { now } = await begin()
  await goTo(at(0, 0))
  expect(now()?.status).toBe('walking')
  await goTo(at(0, 120))
  expect(now()?.progress?.along).toBeCloseTo(120, 0)
  await goTo(at(100, 20))
  expect(now()?.status).toBe('arrived')
  expect(clearWatch).toHaveBeenCalledWith(7)
  expect(service.fetchWalk).toHaveBeenCalledTimes(1)
})

it('asks for a new way only once you have been off it for a while', async () => {
  const { goTo } = phone()
  const { now } = await begin()
  await goTo(at(0, 0))
  await vi.advanceTimersByTimeAsync(30_000)
  await goTo(at(-120, 60))
  await goTo(at(0, 70))
  await vi.advanceTimersByTimeAsync(9_000)
  await goTo(at(-120, 80))
  expect(service.fetchWalk).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(9_000)
  service.fetchWalk.mockRejectedValueOnce(new Error('offline'))
  await goTo(at(-130, 80))
  expect(service.fetchWalk).toHaveBeenCalledTimes(2)
  // The old way stays, and the service gets a rest.
  expect(now()).toMatchObject({ status: 'walking', detour: 'failed' })
  await vi.advanceTimersByTimeAsync(9_000)
  await goTo(at(-140, 80))
  expect(service.fetchWalk).toHaveBeenCalledTimes(2)
  await vi.advanceTimersByTimeAsync(12_000)
  await goTo(at(-140, 85))
  expect(service.fetchWalk).toHaveBeenCalledTimes(3)
  expect(now()?.detour).toBeNull()
})

it('asks nothing while the position is only an area, too far or not allowed', async () => {
  const { goTo, refuse } = phone()
  const { now, stop } = await begin()
  await goTo(at(0, 0), 900)
  expect(now()?.status).toBe('weak')
  await goTo({ lat: 38, lng: 23 })
  expect(now()?.status).toBe('far')
  refuse()
  expect(now()?.status).toBe('blocked')
  expect(service.fetchWalk).not.toHaveBeenCalled()
  // Nothing more is shown once it is closed.
  stop()
  await goTo(at(0, 0))
  expect(now()?.status).toBe('blocked')
})

it('says there is no way, or that it did not load and tries again', async () => {
  const { goTo } = phone()
  const { now } = await begin()
  service.fetchWalk.mockRejectedValueOnce(new Error('down'))
  await goTo(at(0, 0))
  expect(now()?.status).toBe('failed')
  await vi.advanceTimersByTimeAsync(21_000)
  service.fetchWalk.mockResolvedValueOnce(null)
  await goTo(at(0, 1))
  expect(now()?.status).toBe('none')
})
