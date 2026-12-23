import { distanceKm } from '../../lib/geo'
import { travelMinutes } from '../../lib/travelTime'
import type { Booking, ItemType, Meal, PlanItem } from '../../lib/types'

/** Minutes after midnight. */
export const clock = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

type Window = { from: number; to: number; ideal: number; time: string }
export const MEALS: Record<Meal, Window> = {
  lunch: { from: clock('12:00'), to: clock('15:30'), ideal: clock('13:00'), time: '13:30' },
  dinner: { from: clock('19:00'), to: clock('22:30'), ideal: clock('19:30'), time: '20:00' },
}
export const DAY_STARTS = clock('10:00')
const EVENING = clock('17:00')
/** Less free time than this in a meal's window is no time to sit down. */
const ENOUGH_MINUTES = 60

const VISIT_MINUTES: Record<ItemType, number> = { sight: 90, food: 60, stay: 30, transport: 15, other: 60 }
export const visitLength = (item: PlanItem) => item.visitMinutes ?? VISIT_MINUTES[item.type]

/** When each stop would start, taking set times as given and estimating the rest. */
function startTimes(items: PlanItem[]): number[] {
  let free = DAY_STARTS
  let previous: PlanItem | null = null
  return items.map((item) => {
    const travel: number = previous?.coords && item.coords ? travelMinutes(distanceKm(previous.coords, item.coords), item.travelMode ?? 'walk') : 0
    const start = item.time ? clock(item.time) : previous ? free + Math.min(travel, 60) : free
    free = start + visitLength(item)
    previous = item
    return start
  })
}

type Day = {
  date: string
  tripStart: string
  tripEnd: string
  items: PlanItem[]
  bookings: Booking[]
  skipped: Meal[]
}

/** Stretches of the day spent travelling, or not yet at (or already gone from) the destination. */
export function awayTimes(
  { date, tripStart, tripEnd, bookings }: Pick<Day, 'date' | 'tripStart' | 'tripEnd' | 'bookings'>,
  /** Minutes to be there before leaving, and to get away after landing. */
  margin: (kind: Booking['kind']) => [before: number, after: number] = () => [0, 0],
): [from: number, to: number][] {
  return bookings.filter((b) => b.kind !== 'stay' && b.kind !== 'car').flatMap((b): [number, number][] => {
    // Landing on a later day means the first day is still spent on the way.
    if (date === tripStart && b.startDate === date && b.endDate > date) return [[0, clock('24:00')]]
    const [before, after] = margin(b.kind)
    const leaves = b.startDate === date ? b.startTime : null
    const lands = b.endDate === date ? b.endTime : null
    if (!leaves && !lands) return []
    const from = leaves && !(lands && date === tripStart) ? clock(leaves) - before : 0
    const to = lands && !(leaves && date === tripEnd) ? clock(lands) + after : clock('24:00')
    return [[from, to]]
  })
}

function mealOf(item: PlanItem, index: number, items: PlanItem[]): Meal | 'other' | null {
  if (!item.time) {
    const before = items.slice(0, index).findLast((i) => i.time)?.time
    return before && clock(before) >= EVENING ? 'dinner' : null
  }
  const time = clock(item.time)
  return (['lunch', 'dinner'] as const).find((meal) => time >= MEALS[meal].from && time <= MEALS[meal].to) ?? 'other'
}

export type MissingMeal = { meal: Meal; /** The stop it falls before, or null for the end of the day. */ beforeId: string | null }

export function missingMeals(day: Day): MissingMeal[] {
  const { items, skipped } = day
  if (items.length === 0) return []
  const food = items.flatMap((item, i) => (item.type === 'food' ? [mealOf(item, i, items)] : []))
  let untimed = food.filter((meal) => meal === null).length
  const starts = startTimes(items)
  const away = awayTimes(day)
  return (['lunch', 'dinner'] as const).flatMap((meal) => {
    if (food.includes(meal)) return []
    if (untimed > 0) {
      untimed--
      return []
    }
    const { from, to, ideal } = MEALS[meal]
    const lost = Math.max(0, ...away.map(([a, b]) => Math.min(b, to) - Math.max(a, from)))
    if (skipped.includes(meal) || to - from - lost < ENOUGH_MINUTES) return []
    return [{ meal, beforeId: items[starts.findIndex((start) => start >= ideal)]?.id ?? null }]
  })
}
