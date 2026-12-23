import { afterEach, expect, it, vi } from 'vitest'
import { parsePlaces, searchPlaces } from './places'

const feature = (properties: object, coordinates = [-9.2159, 38.6916]) => ({
  type: 'Feature', properties: { osm_type: 'W', osm_id: 1, ...properties }, geometry: { type: 'Point', coordinates },
})
afterEach(() => vi.unstubAllGlobals())

it('reads names, addresses, locations and kinds of place', () => {
  const [tower, cafe, house] = parsePlaces({ features: [
    feature({ name: 'Tower of Belém', street: 'Avenida de Brasília', city: 'Lisbon', country: 'Portugal', osm_key: 'tourism', osm_value: 'attraction' }),
    feature({ osm_id: 2, name: 'Café', osm_key: 'amenity', osm_value: 'cafe', city: 'Lisbon' }),
    feature({ osm_id: 3, street: 'Rua Augusta', housenumber: '5', city: 'Lisbon', osm_key: 'building', osm_value: 'yes' }),
  ] })
  expect(tower).toEqual({
    id: 'W1', name: 'Tower of Belém', address: 'Avenida de Brasília, Lisbon, Portugal',
    coords: { lat: 38.6916, lng: -9.2159 }, type: 'sight',
  })
  expect(cafe?.type).toBe('food')
  expect(house).toMatchObject({ name: 'Rua Augusta 5', address: 'Lisbon', type: 'other' })
})

it('lists a place once when the map data holds it several times', () => {
  const house = (osm_id: number) => feature({ osm_id, name: 'Lisbon House', city: 'Derby' })
  expect(parsePlaces({ features: [house(1), house(2), feature({ osm_id: 3, name: 'Lisbon House', city: 'Leeds' })] }))
    .toHaveLength(2)
})

it('skips results it cannot use', () => {
  expect(parsePlaces({ features: [feature({}), { nonsense: true }] })).toEqual([])
  expect(parsePlaces(null)).toEqual([])
})

it('sends only the text and a rough position', async () => {
  const fetch = vi.fn<(url: URL) => Promise<Response>>(() => Promise.resolve(new Response('{"features":[]}')))
  vi.stubGlobal('fetch', fetch)
  await searchPlaces('Café & bar', { lat: 38.71394, lng: -9.13352 }, new AbortController().signal)
  const params = Object.fromEntries(fetch.mock.calls[0]?.[0].searchParams ?? [])
  expect(params).toEqual({ q: 'Café & bar', limit: '6', lang: 'en', lat: '38.7', lon: '-9.1' })
})
