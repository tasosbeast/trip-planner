import type { ItemType } from '../lib/types'
import { FOOD, STAY, type Place } from './places'

/** The kinds of place that are worth a visit, as the service names their icons. */
const SIGHTS = /museum|attraction|monument|memorial|castle|palace|viewpoint|archaeological|ruins|theatre|gallery|artwork|fountain|park|garden|beach|zoo|aquarium|lighthouse|tower|worship|christian|jewish|muslim|buddhist|hinduist|shintoist|taoist|peak|volcano|cave|waterfall/
const LOCAL_STOPS = new Set(['BUS', 'COACH', 'TRAM'])

function kind(category: string): ItemType {
  // They end in a size, as in "museum_16".
  const name = category.replace(/[_.]\d+$/, '')
  if (FOOD.has(name)) return 'food'
  if (STAY.has(name)) return 'stay'
  if (/station|aerodrome|airport|ferry/.test(name)) return 'transport'
  return SIGHTS.test(name) ? 'sight' : 'other'
}

type Match = {
  type?: string; category?: string; name?: string; id?: string; lat?: number; lon?: number
  street?: string; houseNumber?: string; modes?: string[]
  areas?: { name?: string; adminLevel?: number; default?: boolean }[]
}

export function parseBackup(json: unknown): Place[] {
  if (!Array.isArray(json)) throw new Error('Unexpected search answer')
  const seen = new Set<string>()
  return (json as Match[]).flatMap((match): Place[] => {
    const { type, lat, lon, id = '', areas = [], modes = [] } = match
    if (typeof lat !== 'number' || typeof lon !== 'number' || !match.name) return []
    // Every corner has a bus stop. Stations and ports are places to go to.
    if (type === 'STOP' && modes.every((mode) => LOCAL_STOPS.has(mode))) return []
    const street = [match.street, match.houseNumber].filter(Boolean).join(' ')
    // Bilingual names come as "Αθήνα;Athens".
    const name = type === 'ADDRESS' && street ? street : match.name.split(';').at(-1)?.trim() ?? ''
    const parts = [street, areas.find((a) => a.default)?.name, areas.find((a) => a.adminLevel === 2)?.name]
    const address = [...new Set(parts)].filter((part) => part && part !== name).join(', ')
    if (!name || seen.has(`${name}|${address}`)) return []
    seen.add(`${name}|${address}`)
    // Written as the first service does, so opening hours are found for either.
    const osm = id.match(/^(node|way|relation)\/(\d+)$/)
    return [{
      id: osm ? `${osm[1]?.[0]?.toUpperCase()}${osm[2]}` : type === 'STOP' ? `stop:${id}` : `address:${lat},${lon}`,
      name, address, coords: { lat, lng: lon },
      type: type === 'STOP' ? 'transport' : type === 'ADDRESS' ? 'other' : kind(match.category ?? ''),
    }]
  })
}

/** The same OpenStreetMap places from another service, for when the first is not answering. */
export async function searchBackup(text: string, place: string | null, signal: AbortSignal, only?: 'addresses'): Promise<Place[]> {
  const url = new URL('https://api.transitous.org/api/v1/geocode')
  url.search = new URLSearchParams({ text, language: 'en', ...(place && { place }), ...(only && { type: 'ADDRESS' }) }).toString()
  const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]) })
  if (!response.ok) throw new Error(`Second place search failed: ${response.status}`)
  return parseBackup(await response.json()).slice(0, 6)
}
