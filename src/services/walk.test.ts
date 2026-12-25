import { expect, it } from 'vitest'
import { parseWalk } from './walk'

const step = (type: string, before: number, after: number, name: string, coordinates: [number, number][], mode = 'walking') =>
  ({ name, mode, maneuver: { type, bearing_before: before, bearing_after: after }, geometry: { coordinates } })
const answer = (steps: unknown[], away = 4) => ({ code: 'Ok', waypoints: [{ distance: 3 }, { distance: away }], routes: [{ duration: 600, legs: [{ steps }] }] })

// 0.001 degrees at the equator is about 111 m.
const steps = [
  step('depart', 0, 0, 'First Street', [[0, 0], [0, 0.001]]),
  step('new name', 0, 2, 'Second Street', [[0, 0.001], [0, 0.002]]),
  step('turn', 0, 270, 'Third Street', [[0, 0.002], [-0.001, 0.002]]),
  // Left and right within a few metres is only crossing over.
  step('turn', 270, 180, '', [[-0.001, 0.002], [-0.001, 0.00195]]),
  step('turn', 180, 270, 'Fourth Street', [[-0.001, 0.00195], [-0.002, 0.00195]]),
  step('turn', 270, 0, '', [[-0.002, 0.00195], [-0.002, 0.003]]),
  step('arrive', 0, 0, '', [[-0.002, 0.003], [-0.002, 0.003]]),
]

it('keeps the turns that matter, with where they are', () => {
  const walk = parseWalk(answer(steps))
  expect(walk?.startName).toBe('First Street')
  expect(walk?.minutes).toBe(10)
  expect(walk?.turns.map(({ at, ...t }) => ({ ...t, at: Math.round(at / 10) * 10 }))).toEqual([
    { kind: 'left', name: 'Third Street', at: 220 },
    { kind: 'right', name: '', at: 450 },
  ])
  expect(walk?.line).toHaveLength(7)
  expect(walk?.along).toHaveLength(7)
  expect(walk?.along.at(-1)).toBe(walk?.metres)
})

it('tells of a ferry, and refuses a way that ends far from the place', () => {
  const ferry = [steps[0], step('notification', 0, 0, 'Cacilheiro', [[0, 0.001], [0, 0.01]], 'ferry')]
  expect(parseWalk(answer(ferry))?.turns).toMatchObject([{ kind: 'ferry', name: 'Cacilheiro' }])
  expect(parseWalk(answer(steps, 5000))).toBeNull()
  expect(parseWalk({ code: 'NoRoute' })).toBeNull()
  expect(() => parseWalk({ code: 'Ok', routes: [] })).toThrow()
})
