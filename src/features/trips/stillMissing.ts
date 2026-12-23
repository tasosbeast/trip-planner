import { addDays, tripDays } from '../../lib/dates'
import type { Booking, PlanItem, TripSummary } from '../../lib/types'

/** What a trip still needs, from today on once it has started. */
export function stillMissing(
  { startDate, endDate }: Pick<TripSummary, 'startDate' | 'endDate'>,
  items: PlanItem[],
  bookings: Booking[],
  today: string,
): { days: number; nights: number } {
  const dates = tripDays(startDate, endDate).map((date, day) => ({ date, day })).filter(({ date }) => date >= today)
  const travels = bookings.filter((b) => b.kind !== 'stay')
  const days = dates.filter(({ date, day }) =>
    !items.some((i) => i.dayIndex === day) && !travels.some((b) => b.startDate === date || b.endDate === date))
  // The night after the last day is spent at home. A night on the way needs no bed.
  const nights = dates.filter(({ date, day }) =>
    date < endDate &&
    !items.some((i) => i.dayIndex === day && i.type === 'stay') &&
    !bookings.some((b) => b.kind !== 'car' && b.startDate <= date && b.endDate >= addDays(date, 1)))
  return { days: days.length, nights: nights.length }
}
