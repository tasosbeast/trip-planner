import { distanceKm } from '../lib/geo'
import type { OpeningHours } from '../lib/hours'
import { webLink } from '../lib/links'
import { readOsmHours } from '../lib/readHours'
import type { Coords } from '../lib/types'

const API = 'https://nominatim.openstreetmap.org'
/** The service allows one request a second. */
const PAUSE_MS = 1100
/** Farther than this it is another place with the same name. */
const SAME_PLACE_KM = 0.3

export type FoundHours = { hours: OpeningHours | null; website: string | null }

type Row = { lat?: unknown; lon?: unknown; extratags?: Record<string, unknown> | null }

export function parseFound(json: unknown, near: Coords | null): FoundHours | null {
  if (!Array.isArray(json)) return null
  const places = (json as Row[]).flatMap(({ lat, lon, extratags }) => {
    const text = (key: string) => (typeof extratags?.[key] === 'string' ? extratags[key] : null)
    const km = near ? distanceKm(near, { lat: Number(lat), lng: Number(lon) }) : 0
    const site = text('website') ?? text('contact:website')
    const tag = text('opening_hours')
    return km <= SAME_PLACE_KM ? [{ km, hours: tag ? readOsmHours(tag) : null, website: site && webLink(site) }] : []
  }).sort((a, b) => a.km - b.km)
  // The same place is often there twice, as a building and as a museum, and one of them has the hours.
  const best = places.find((p) => p.hours) ?? places.find((p) => p.website) ?? places[0]
  return best ? { hours: best.hours, website: best.website } : null
}

let last: Promise<unknown> = Promise.resolve()

async function ask(path: string, params: Record<string, string>, near: Coords | null): Promise<FoundHours | null> {
  const turn = last
  last = turn.then(() => new Promise((done) => setTimeout(done, PAUSE_MS)))
  await turn
  const url = `${API}/${path}?${new URLSearchParams({ format: 'jsonv2', extratags: '1', ...params }).toString()}`
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  if (!response.ok) throw new Error(`Opening hours search failed: ${response.status}`)
  return parseFound(await response.json(), near)
}

/** Hours of a place chosen from the search, by its number in OpenStreetMap, like W123. */
export const hoursOfPlace = (osmId: string) =>
  /^[NWR]\d+$/.test(osmId) ? ask('lookup', { osm_ids: osmId }, null) : Promise.resolve(null)

/** Hours of a stop that only has a name and a spot. */
export const hoursNearby = (name: string, { lat, lng }: Coords) =>
  ask('search', { q: name, limit: '5', bounded: '1', viewbox: [lng - 0.01, lat + 0.01, lng + 0.01, lat - 0.01].map((n) => n.toFixed(4)).join(',') }, { lat, lng })
