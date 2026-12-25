import type { Coords, ItemType } from '../lib/types'
import { searchBackup } from './placesBackup'

export type Place = { id: string; name: string; address: string; coords: Coords; type: ItemType }

export const FOOD = new Set(['restaurant', 'cafe', 'bar', 'pub', 'fast_food', 'food_court', 'ice_cream', 'biergarten', 'bakery', 'pastry'])
export const STAY = new Set(['hotel', 'hostel', 'guest_house', 'apartment', 'motel', 'chalet', 'camp_site', 'alpine_hut'])
const TRANSPORT = new Set(['bus_station', 'ferry_terminal', 'station', 'aerodrome', 'terminal'])
const SIGHT_KEYS = new Set(['tourism', 'historic', 'leisure', 'natural'])

function placeType(key: string, value: string): ItemType {
  if (FOOD.has(value)) return 'food'
  if (STAY.has(value)) return 'stay'
  if (TRANSPORT.has(value) || ['railway', 'aeroway', 'public_transport'].includes(key)) return 'transport'
  if (SIGHT_KEYS.has(key) || ['place_of_worship', 'theatre', 'marketplace'].includes(value)) return 'sight'
  return 'other'
}

type Feature = { properties?: Record<string, unknown>; geometry?: { coordinates?: unknown[] } }

/** Reads Photon's answer defensively: it is an outside service without a versioned format. */
export function parsePlaces(json: unknown): Place[] {
  const features = (json as { features?: Feature[] } | null)?.features
  if (!Array.isArray(features)) return []
  const seen = new Set<string>()
  return features.flatMap(({ properties, geometry }) => {
    const text = (key: string) => (typeof properties?.[key] === 'string' ? properties[key] : '')
    const [lng, lat] = geometry?.coordinates ?? []
    const street = [text('street'), text('housenumber')].filter(Boolean).join(' ')
    const name = text('name') || street
    if (!name || typeof lat !== 'number' || typeof lng !== 'number') return []
    const parts = [text('name') ? street : '', text('city') || text('county'), text('country')]
    const address = [...new Set(parts)].filter((part) => part && part !== name).join(', ')
    if (seen.has(`${name}|${address}`)) return []
    seen.add(`${name}|${address}`)
    return [{
      id: `${text('osm_type')}${String(properties?.osm_id)}`,
      name,
      address,
      coords: { lat, lng },
      type: placeType(text('osm_key'), text('osm_value')),
    }]
  })
}

/** Photon normally answers well within a second. */
const PATIENCE_MS = 3000
const REST_MS = 5 * 60_000
/** After Photon fails it is left alone for a while, so nobody waits for it at every letter. */
export const outage = { until: 0 }

async function askPhoton(url: URL, signal: AbortSignal): Promise<Place[]> {
  if (Date.now() < outage.until) throw new Error('Place search is resting')
  try {
    const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(PATIENCE_MS)]) })
    if (!response.ok) throw new Error(`Place search failed: ${response.status}`)
    return parsePlaces(await response.json())
  } catch (error) {
    // Typing on cancels a search, which says nothing about the service.
    if (!signal.aborted) outage.until = Date.now() + REST_MS
    throw error
  }
}

/** Restaurants and cafes within about a kilometre. */
export async function nearbyFood(at: Coords, signal: AbortSignal): Promise<Place[]> {
  const url = new URL('https://photon.komoot.io/reverse')
  url.search = new URLSearchParams([
    ['lat', String(at.lat)], ['lon', String(at.lng)], ['radius', '1'], ['limit', '12'], ['lang', 'en'],
    ['osm_tag', 'amenity:restaurant'], ['osm_tag', 'amenity:cafe'],
  ]).toString()
  return askPhoton(url, signal)
}

/** About 10 km precision: enough to rank results without sharing exact plans. */
const rough = ({ lat, lng }: Coords) => [lat.toFixed(1), lng.toFixed(1)] as const

/** Searches OpenStreetMap, preferring places near the trip. An address is looked for only among streets and houses. */
export async function searchPlaces(query: string, near: Coords | null, signal: AbortSignal, only?: 'addresses'): Promise<Place[]> {
  const url = new URL('https://photon.komoot.io/api/')
  const params = new URLSearchParams({ q: query, limit: '6', lang: 'en' })
  if (near) {
    const [lat, lon] = rough(near)
    params.set('lat', lat)
    params.set('lon', lon)
  }
  if (only) for (const layer of ['house', 'street']) params.append('layer', layer)
  url.search = params.toString()
  try {
    return await askPhoton(url, signal)
  } catch {
    signal.throwIfAborted()
    return searchBackup(query, near && rough(near).join(','), signal, only)
  }
}
