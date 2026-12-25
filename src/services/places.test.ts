import { afterEach, expect, it, vi } from 'vitest'
import { nearbyFood, outage, parsePlaces, searchPlaces } from './places'
import { parseBackup } from './placesBackup'

const feature = (properties: object, coordinates = [-9.2159, 38.6916]) => ({
  type: 'Feature', properties: { osm_type: 'W', osm_id: 1, ...properties }, geometry: { type: 'Point', coordinates },
})
afterEach(() => {
  vi.unstubAllGlobals()
  outage.until = 0
})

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

const areas = [{ name: 'Greece', adminLevel: 2 }, { name: 'Attica', adminLevel: 4 }, { name: 'Athens', adminLevel: 7, default: true }]
const museum = { type: 'PLACE', category: 'museum_16', name: 'Acropolis Museum', id: 'way/983921252', lat: 37.9689, lon: 23.7281, country: 'GR', areas }

it('reads the second service in the same way as the first', () => {
  expect(parseBackup([
    museum,
    { ...museum, category: 'restaurant_14', name: 'Taverna', id: 'node/5', street: 'Makri', houseNumber: '2' },
    { type: 'ADDRESS', name: 'Makri, 4', id: '', street: 'Makri', houseNumber: '4', lat: 37.96, lon: 23.72, areas },
    { type: 'STOP', name: 'Makri', id: 'a_1', lat: 37.96, lon: 23.72, areas, modes: ['BUS'] },
    { type: 'STOP', name: 'Αθήνα;Athens', id: 'a_2', lat: 37.99, lon: 23.72, areas, modes: ['BUS', 'REGIONAL_RAIL'] },
    { type: 'PLACE', name: 'Nowhere' },
  ])).toEqual([
    { id: 'W983921252', name: 'Acropolis Museum', address: 'Athens, Greece', coords: { lat: 37.9689, lng: 23.7281 }, type: 'sight' },
    { id: 'N5', name: 'Taverna', address: 'Makri 2, Athens, Greece', coords: { lat: 37.9689, lng: 23.7281 }, type: 'food' },
    { id: 'address:37.96,23.72', name: 'Makri 4', address: 'Athens, Greece', coords: { lat: 37.96, lng: 23.72 }, type: 'other' },
    { id: 'stop:a_2', name: 'Athens', address: 'Greece', coords: { lat: 37.99, lng: 23.72 }, type: 'transport' },
  ])
  expect(() => parseBackup({ error: 'x' })).toThrow()
})

it('asks the second service when the first is not answering, and then leaves the first alone', async () => {
  const asked: URL[] = []
  vi.stubGlobal('fetch', (url: URL) => {
    asked.push(url)
    return url.hostname === 'photon.komoot.io' ? Promise.reject(new TypeError('blocked')) : Promise.resolve(Response.json([museum]))
  })
  const { signal } = new AbortController()
  expect((await searchPlaces('Acropolis', { lat: 37.9715, lng: 23.7257 }, signal))[0]?.name).toBe('Acropolis Museum')
  await searchPlaces('Makri 4', null, signal, 'addresses')
  expect(asked.map((u) => u.hostname)).toEqual(['photon.komoot.io', 'api.transitous.org', 'api.transitous.org'])
  expect(Object.fromEntries(asked[1]?.searchParams ?? [])).toEqual({ text: 'Acropolis', language: 'en', place: '38.0,23.7' })
  expect(asked[2]?.searchParams.get('type')).toBe('ADDRESS')
  await expect(nearbyFood({ lat: 37.9, lng: 23.7 }, signal)).rejects.toThrow()
  expect(asked).toHaveLength(3)
})

it('does not take a cancelled search for a service that is down', async () => {
  const stop = new AbortController()
  const fetch = vi.fn(() => { stop.abort(); return Promise.reject(new DOMException('Aborted', 'AbortError')) })
  vi.stubGlobal('fetch', fetch)
  await expect(searchPlaces('Acropolis', null, stop.signal)).rejects.toThrow()
  expect(fetch).toHaveBeenCalledOnce()
  expect(outage.until).toBe(0)
})
