import { expect, it } from 'vitest'
import { groupThings, usualThings, type Thing } from './packing'

const people = [{ id: 'me', name: 'Anna', left: false }, { id: 'ben', name: 'Ben', left: false }, { id: 'cat', name: 'Cat', left: true }]
const thing = (title: string, who: string | null): Thing => ({ id: title, title, who, packed: false })

it('puts yours first, then what nobody brings, then the others', () => {
  const groups = groupThings([thing('Rope', 'ben'), thing('Tent', null), thing('Map', 'me')], people, 'me')
  expect(groups.map((g) => [g.title, g.things.map((t) => t.title)])).toEqual([['You', ['Map']], ['Nobody yet', ['Tent']], ['Ben', ['Rope']]])
})

it('asks for a new person when someone left', () => {
  expect(groupThings([thing('Stove', 'cat')], people, 'me')).toMatchObject([{ title: 'Nobody yet' }])
})

it('offers what suits the weather', () => {
  const offered = (min: number, max: number, rainy: boolean) => usualThings([], 'me', { min, max, rainy })
  expect(offered(18, 30, false)).toEqual(expect.arrayContaining(['Sunscreen', 'Sun hat']))
  expect(offered(18, 30, false)).not.toContain('Rain jacket')
  expect(offered(-2, 5, true)).toEqual(expect.arrayContaining(['Rain jacket', 'Warm jacket', 'Hat and gloves']))
  expect(offered(-2, 5, true)).not.toContain('Sunscreen')
})

it('offers the usual things until you have them, whoever else does', () => {
  const offered = usualThings([thing(' passport or id', 'me'), thing('Medicine', 'ben')], 'me')
  expect(offered).not.toContain('Passport or ID')
  expect(offered).toContain('Medicine')
})
