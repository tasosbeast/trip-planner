import { expect, it } from 'vitest'
import type { RidePart } from '../../services/transit'
import { boardedBy, rideNow, rideOf } from './ride'

const M = 1 / 111_195
const at = (x: number, y = 0) => ({ lng: x * M, lat: y * M })
/** Four stops, 1 km apart along the equator, two minutes each. */
const part: RidePart = {
  mode: 'bus', name: '728', from: 'A', to: 'D', minutes: 6, stops: 3, line: [[0, 0], [1000 * M, 0], [3000 * M, 0]],
  calls: ['A', 'B', 'C', 'D'].map((name, i) => ({ name, coords: at(i * 1000, 5), minute: i * 2 })),
}
const ride = rideOf(part)!
const start = 1_000_000_000
const min = (n: number) => start + n * 60_000
const fix = (x: number, minute: number, y = 0, accuracy = 10) => ({ coords: at(x, y), accuracy, at: min(minute) })
const now = (f: ReturnType<typeof fix> | null, minute: number) => rideNow(ride, f, start, min(minute))

it('counts the stops left by where you are, however late it runs', () => {
  expect(ride.marks.map((m) => Math.round(m / 10) * 10)).toEqual([0, 1000, 2000, 3000])
  expect(now(fix(500, 9), 9)).toMatchObject({ next: 1, left: 3, minutesLeft: 5, isGuess: false, isThere: false })
  // At the stop, the one after is next.
  expect(now(fix(985, 3), 3)).toMatchObject({ next: 2, left: 2 })
  expect(now(fix(2500, 5), 5)).toMatchObject({ next: 3, left: 1, isThere: false })
  expect(now(fix(2950, 6), 6)).toMatchObject({ left: 1, isThere: true })
})

it('goes on by the time where there is no position, from the last one known', () => {
  expect(now(null, 3)).toMatchObject({ next: 2, left: 2, isGuess: true })
  expect(now(fix(500, 9), 11)).toMatchObject({ next: 2, minutesLeft: 3, isGuess: true })
  // A position that only knows the area says nothing.
  expect(now(fix(2900, 1, 0, 900), 1)).toMatchObject({ next: 1, isGuess: true })
  expect(now(null, 30)).toMatchObject({ left: 1, minutesLeft: 1, isThere: true })
})

it('notices when you are somewhere else', () => {
  expect(now(fix(1500, 3, 600), 3)).toMatchObject({ isAway: true, isGuess: true })
  expect(now(fix(4000, 7), 7).isAway).toBe(true)
})

it('sees that you got on, and when', () => {
  expect(boardedBy(ride, fix(20, 5))).toBeNull()
  expect(boardedBy(ride, fix(500, 5, 90))).toBeNull()
  expect(boardedBy(ride, fix(500, 5))).toBeCloseTo(min(4), -3)
})

it('still guides where only the ends are known, and gives up without them', () => {
  const bare = rideOf({ ...part, calls: [] })!
  expect(bare).toMatchObject({ hasStops: false })
  expect(rideNow(bare, null, start, min(2))).toMatchObject({ left: 1, minutesLeft: 4 })
  expect(rideOf({ ...part, calls: [], line: [] })).toBeNull()
})
