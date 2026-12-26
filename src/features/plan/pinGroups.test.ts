import { expect, it } from 'vitest'
import { pinGroups, zoomApart } from './pinGroups'
import { sampleTrip } from './sampleTrip'

const at = (id: string, x: number, y = 0) => ({ id, x, y })
const ids = (groups: { id: string }[][]) => groups.map((g) => g.map((s) => s.id).join(''))

it('groups only pins that cover each other', () => {
  expect(ids(pinGroups([at('a', 0), at('b', 10), at('c', 60)]))).toEqual(['ab', 'c'])
  expect(ids(pinGroups([at('a', 0), at('b', 30)]))).toEqual(['a', 'b'])
  expect(pinGroups([])).toEqual([])
})

it('joins a group that comes to cover another', () => {
  // On its own c has room next to a, but not next to the middle of a and b.
  expect(ids(pinGroups([at('a', 0), at('c', 40), at('b', 28)]))).toEqual(['abc'])
})

it('keeps every pin exactly once', () => {
  const spots = Array.from({ length: 200 }, (_, i) => at(String(i), (i * 37) % 400, (i * 91) % 600))
  expect(pinGroups(spots).flat().map((s) => s.id).sort()).toEqual(spots.map((s) => s.id).sort())
})

it('knows how far to zoom in, and when that is no use', () => {
  const [pena, regaleira] = ['pena', 'regaleira'].map((id) => sampleTrip.items.find((i) => i.id === id)!.coords!)
  expect(zoomApart([pena!, regaleira!])).toBeGreaterThan(11)
  expect(zoomApart([pena!, regaleira!])).toBeLessThan(15)
  expect(zoomApart([pena!, { ...pena! }])).toBeNull()
  // Two in one place and one elsewhere still come apart from each other.
  expect(zoomApart([pena!, { ...pena! }, regaleira!])).toBeCloseTo(zoomApart([pena!, regaleira!])!)
})
