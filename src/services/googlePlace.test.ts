import { afterEach, expect, it, vi } from 'vitest'
import { readGooglePlace } from './googlePlace'
import { outage } from './places'

const feature = (osm_id: number, name: string, street: string, lng: number, lat: number, osm_value = 'yes') => ({
  properties: { osm_type: 'N', osm_id, name, street, city: 'Tarragona', osm_key: 'amenity', osm_value }, geometry: { coordinates: [lng, lat] },
})
/** Answers by kind of question: the short link, a name, or an address. */
function services({ link, names = [], streets = [] }: { link?: Response; names?: object[]; streets?: object[] }) {
  const asked: URL[] = []
  vi.stubGlobal('fetch', (input: URL | string) => {
    const url = new URL(input, 'https://app.test')
    asked.push(url)
    if (url.pathname === '/api/map-link') return Promise.resolve(link)
    return Promise.resolve(Response.json({ features: url.searchParams.has('layer') ? streets : names }))
  })
  return asked
}
const read = (link: string) => readGooglePlace(link, null, new AbortController().signal)
afterEach(() => {
  vi.unstubAllGlobals()
  outage.until = 0
})

const PHONE = 'https://maps.google.com?q=Vodafone,+Rambla+Nova,+108,+43001+Tarragona&ftid=0x12a38b3cb3590f93:0x1dbad5c6202a4f36'

it('keeps the exact position of a link, and takes only the kind of place from the search', async () => {
  services({ names: [feature(1, 'Museum Cafe', '', 1.2002, 41.1001, 'cafe'), feature(2, 'Museum Cafe', '', 1.3, 41.1)] })
  expect(await read('https://www.google.com/maps/place/Museum+Cafe/data=!8m2!3d41.1!4d1.2')).toMatchObject({
    kind: 'place', places: [{ name: 'Museum Cafe', coords: { lat: 41.1, lng: 1.2 }, type: 'food', osmId: 'N1' }],
  })
})

it('gives the exact position even when the search is not answering', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new Error('down')))
  expect(await read('https://www.google.com/maps/place/Museum+Cafe/data=!8m2!3d41.1!4d1.2')).toMatchObject({ places: [{ coords: { lat: 41.1, lng: 1.2 }, osmId: null }] })
})

it('opens a short link and finds the place by name in its area, the one on its street first', async () => {
  const asked = services({
    link: Response.json({ url: PHONE }),
    names: [feature(1, 'Vodafone', 'Carrer Gran', 1.54, 41.22), feature(2, 'Vodafone', 'Rambla Nova', 1.53, 41.21), feature(3, 'Vodafone', 'Rambla Nova', 2.17, 41.38), feature(4, 'Orange', 'Rambla Nova', 1.53, 41.21)],
  })
  const answer = await read('https://maps.app.goo.gl/uMZJZxdWNGg1Ci7f7?g_st=ic')
  expect(answer.kind === 'place' && answer.places.map((p) => p.osmId)).toEqual(['N2', 'N1'])
  expect(asked[0]?.search).toBe('?path=uMZJZxdWNGg1Ci7f7')
  expect(asked[1]?.searchParams.get('q')).toBe('Vodafone')
})

it('looks again without the kind of place, which the map often leaves out', async () => {
  const asked: string[] = []
  vi.stubGlobal('fetch', (url: URL) => {
    const text = url.searchParams.get('q') ?? ''
    asked.push(text)
    return Promise.resolve(Response.json({ features: text === 'Politics and Prose' ? [feature(5, 'Politics and Prose', 'Main', 1.2, 41.1)] : [] }))
  })
  expect(await read('https://maps.google.com?q=Politics+and+Prose+Bookstore,+5+Main+St')).toMatchObject({ places: [{ name: 'Politics and Prose Bookstore', osmId: 'N5' }] })
  expect(asked).toEqual(['Politics and Prose Bookstore', 'Politics and Prose'])
})

it('falls back to the street, and says so', async () => {
  const asked = services({ streets: [feature(9, 'Rambla Nova', '', 1.53, 41.21)] })
  expect(await read(PHONE)).toMatchObject({ places: [{ name: 'Vodafone', address: 'Rambla Nova, 108, 43001 Tarragona', osmId: null, where: 'Around Rambla Nova. Check the pin on the map.' }] })
  expect(asked[1]?.searchParams.get('q')).toBe('Rambla Nova, 108, Tarragona')
})

it('never guesses: a place that is not found keeps its name and address', async () => {
  services({ streets: [feature(9, 'Rambla Nova', '', 9, 45)] })
  expect(await read(PHONE)).toEqual({ kind: 'place', name: 'Vodafone', address: 'Rambla Nova, 108, 43001 Tarragona', places: [] })
})

it('still knows the name and address when the search is not answering, and says so', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new Error('down')))
  expect(await read(PHONE)).toEqual({ kind: 'place', name: 'Vodafone', address: 'Rambla Nova, 108, 43001 Tarragona', places: [], isUnsearched: true })
})

it('tells a link that leads nowhere from a server that is not answering', async () => {
  services({ link: new Response(null, { status: 404 }) })
  expect(await read('https://maps.app.goo.gl/uMZJZxdWNGg1Ci7f7')).toEqual({ kind: 'unknown' })
  services({ link: new Response(null, { status: 502 }) })
  await expect(read('https://maps.app.goo.gl/uMZJZxdWNGg1Ci7f7')).rejects.toThrow('502')
})
