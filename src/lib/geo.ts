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
  return Math.min(138, Math.round(48 + 16 * Math.sqrt(km ?? 0)))
}

/** The point a fraction (0 to 1) of the way along a route, by distance. */
export function pointAlong(route: Coords[], fraction: number): Coords | null {
  const last = route.at(-1)
  if (!last) return null
  const lengths = route.slice(1).map((point, i) => distanceKm(route[i] ?? point, point))
  let left = lengths.reduce((a, b) => a + b, 0) * Math.max(fraction, 0)
  for (const [i, length] of lengths.entries()) {
    const from = route[i]
    const to = route[i + 1]
    if (from && to && left < length) {
      const t = left / length
      return { lat: from.lat + (to.lat - from.lat) * t, lng: from.lng + (to.lng - from.lng) * t }
    }
    left -= length
  }
  return last
}

/** Points along the shortest path over the globe. Longitudes may pass 180, so a line never jumps across the map. */
export function flightArc(from: Coords, to: Coords, steps = 64): Coords[] {
  const angle = distanceKm(from, to) / EARTH_RADIUS_KM
  if (angle < 1e-6) return [from, to]
  const vector = ({ lat, lng }: Coords) =>
    [Math.cos(rad(lat)) * Math.cos(rad(lng)), Math.cos(rad(lat)) * Math.sin(rad(lng)), Math.sin(rad(lat))] as const
  const [a, b] = [vector(from), vector(to)]
  let last = from.lng
  return Array.from({ length: steps + 1 }, (_, i) => {
    const [p, q] = [Math.sin((1 - i / steps) * angle) / Math.sin(angle), Math.sin((i / steps) * angle) / Math.sin(angle)]
    const [x, y, z] = [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q]
    const lng = (Math.atan2(y, x) * 180) / Math.PI
    last = lng + 360 * Math.round((last - lng) / 360)
    return { lat: (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI, lng: last }
  })
}

export function formatKm(km: number): string {
  if (km < 0.95) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`
}
