import type { TravelMode } from './types'

type Profile = {
  /** Minutes of waiting, boarding or parking. */
  fixed: number
  /** Speed in km/h for each stretch, up to that many km. Longer journeys use faster roads and lines. */
  speeds: [upTo: number, kmh: number][]
  /** How much longer the real route is than a straight line. */
  detour?: number
}

const CAR: Profile['speeds'] = [[10, 25], [50, 55], [Infinity, 85]]

const PROFILES: Record<TravelMode, Profile> = {
  walk: { fixed: 0, speeds: [[Infinity, 5]] },
  bike: { fixed: 2, speeds: [[Infinity, 14]] },
  metro: { fixed: 8, speeds: [[Infinity, 32]] },
  tram: { fixed: 7, speeds: [[Infinity, 15]] },
  bus: { fixed: 8, speeds: [[10, 16], [50, 45], [Infinity, 70]] },
  train: { fixed: 10, speeds: [[10, 40], [50, 65], [Infinity, 100]] },
  car: { fixed: 3, speeds: CAR },
  taxi: { fixed: 6, speeds: CAR },
  ferry: { fixed: 20, speeds: [[Infinity, 32]], detour: 1.1 },
  // Includes getting through both airports.
  plane: { fixed: 150, speeds: [[Infinity, 700]], detour: 1.05 },
}

/** Rough door-to-door minutes from a straight-line distance. Not a timetable. */
export function travelMinutes(km: number, mode: TravelMode): number {
  const { fixed, speeds, detour = 1.25 } = PROFILES[mode]
  const route = km * detour
  let minutes = fixed
  let done = 0
  for (const [upTo, kmh] of speeds) {
    const stretch = Math.max(0, Math.min(route, upTo) - done)
    minutes += (stretch / kmh) * 60
    done += stretch
  }
  // Anything finer than five minutes would look more certain than it is.
  return minutes < 10 ? Math.max(1, Math.round(minutes)) : Math.round(minutes / 5) * 5
}

/** Door-to-door minutes from the time on the road, with parking or waiting for a taxi. */
export const routeMinutes = (minutes: number, mode: TravelMode) => Math.max(1, Math.round(minutes + PROFILES[mode].fixed))

export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours && `${hours} h`, (rest || !hours) && `${rest} min`].filter(Boolean).join(' ')
}
