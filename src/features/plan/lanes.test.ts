import { expect, it } from 'vitest'
import { lanes } from './lanes'

const [a, b, c] = [{ lat: 0, lng: 0 }, { lat: 0, lng: 3 }, { lat: 1, lng: 2 }]
const leg = (id: string, from: typeof a, to: typeof a, line: [number, number][]) => ({ id, from, to, route: { km: 1, minutes: 1, line } })

it('gives journeys along the same road their own lanes', () => {
  const result = lanes([
    leg('there', a, b, [[0.1, 0], [1, 0], [2, 0]]),
    leg('back', b, a, [[2, 0], [1, 0], [0.1, 0]]),
    leg('again', a, c, [[0.1, 0], [1, 0], [1, 1]]),
    leg('elsewhere', c, b, [[2, 1], [3, 1]]),
  ])
  // The way back is on the other side already.
  expect(Object.fromEntries(result)).toEqual({ there: 0, back: 0, again: 1, elsewhere: 0 })
})

it('has a limit', () => {
  const same = Array.from({ length: 6 }, (_, i) => leg(String(i), a, b, [[1, 0], [2, 0]]))
  expect([...lanes(same).values()]).toEqual([0, 1, 2, 3, 3, 3])
})
