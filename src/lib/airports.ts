import type { Coords } from './types'

export type Airport = { code: string; name: string; city: string; country: string; coords: Coords }
type Row = [code: string, name: string, city: string, country: string, lat: number, lng: number]

let loading: Promise<Airport[]> | undefined

/** Loaded only when someone enters a ticket. Large airports come first. */
export function loadAirports(): Promise<Airport[]> {
  loading ??= import('../data/airports.json').then(
    ({ default: rows }) => (rows as Row[]).map(([code, name, city, country, lat, lng]) => ({ code, name, city, country, coords: { lat, lng } })),
    (error: unknown) => {
      loading = undefined
      throw error
    },
  )
  return loading
}

/** Lower case without accents, so Zürich matches zurich. */
export const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function searchAirports(airports: Airport[], text: string): Airport[] {
  const query = plain(text.trim())
  if (query.length < 2) return []
  const rank = ({ code, name, city }: Airport) => {
    if (code.toLowerCase() === query) return 0
    if (plain(city).startsWith(query)) return 1
    if (plain(name).startsWith(query)) return 2
    return plain(`${city} ${name}`).includes(` ${query}`) ? 3 : 4
  }
  return airports
    .map((airport) => ({ airport, rank: rank(airport) }))
    .filter((r) => r.rank < 4)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 6)
    .map((r) => r.airport)
}

export const airportLabel = ({ city, name, code }: Airport) => `${city || name} (${code})`
