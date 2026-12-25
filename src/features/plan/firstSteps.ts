import type { Trip } from '../../lib/types'

/** Enough to see a day take shape. */
export const ENOUGH_PLACES = 3
/** From here on the plan is no longer new, and whoever made it knows the way. */
const NEW_UNTIL = 6

export type FirstSteps = {
  travel: boolean
  /** Left out when there is no night to spend. */
  stay: boolean | null
  places: number
  /** All of it is there, and only the days are still empty. */
  isReady: boolean
}

/** What to begin a new trip with. null once the plan is under way, or the trip has begun. */
export function firstSteps(trip: Pick<Trip, 'startDate' | 'endDate' | 'items' | 'bookings'>, today: string): FirstSteps | null {
  const { items, bookings } = trip
  const placed = items.filter((i) => i.dayIndex !== null).length
  if (trip.startDate <= today || placed >= NEW_UNTIL) return null
  const travel = bookings.some((b) => b.kind !== 'stay')
  const stay = trip.startDate === trip.endDate ? null : bookings.some((b) => b.kind === 'stay') || items.some((i) => i.type === 'stay')
  const places = items.filter((i) => i.type !== 'stay').length
  const isReady = travel && stay !== false && places >= ENOUGH_PLACES
  return isReady && placed > 0 ? null : { travel, stay, places, isReady }
}
