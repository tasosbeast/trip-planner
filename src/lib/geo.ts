import type { Coords, PlanItem } from './types'

const EARTH_RADIUS_KM = 6371
const rad = (deg: number) => (deg * Math.PI) / 180

/** Straight-line distance (haversine). */
export function distanceKm(a: Coords, b: Coords): number {
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h))
}

/** For each stop, the distance from the previous stop that has a location. */
export function legs(items: PlanItem[]): (number | null)[] {
  let previous: Coords | null = null
  return items.map(({ coords }) => {
    if (!coords) return null
    const km = previous && distanceKm(previous, coords)
    previous = coords
    return km
  })
}

/** Pixels between two stops in the day list. Square root keeps short legs distinguishable. */
export function gapHeight(km: number | null): number {
  return Math.min(110, Math.round(20 + 16 * Math.sqrt(km ?? 0)))
}

export function formatKm(km: number): string {
  if (km < 0.95) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`
}
