import { addDays, tripDays } from '../../lib/dates'
import { distanceKm } from '../../lib/geo'
import type { Coords, Trip } from '../../lib/types'
import { area, FORECAST_DAYS } from '../../services/weather'

/** Nearer than this it is the same weather. */
const SAME_AREA_KM = 40

export type DayArea = { date: string; area: Coords | null; /** No forecast reaches past days or the far future. */ hasForecast: boolean }

/** Where each day is spent: among its stops, or else where you sleep, or else where you were. */
export function dayAreas(trip: Pick<Trip, 'startDate' | 'endDate' | 'items' | 'bookings'>, today: string): DayArea[] {
  let last: Coords | null = null
  return tripDays(trip.startDate, trip.endDate).map((date, day) => {
    const stops = trip.items.flatMap((i) => (i.dayIndex === day && i.coords ? [i.coords] : []))
    const sleeps = (from: string) => trip.bookings.find((b) => b.kind === 'stay' && b.coords && b.startDate <= from && b.endDate > from)?.coords ?? null
    const here = middleStop(stops) ?? sleeps(date) ?? sleeps(addDays(date, -1))
    if (here && (!last || distanceKm(last, here) > SAME_AREA_KM)) last = area(here)
    return { date, area: last, hasForecast: date >= today && date < addDays(today, FORECAST_DAYS) }
  })
}

/** The stop closest to all others, so one far stop does not move the day into the sea between. */
function middleStop(stops: Coords[]): Coords | null {
  const total = (from: Coords) => stops.reduce((sum, to) => sum + distanceKm(from, to), 0)
  return stops.reduce<Coords | null>((best, stop) => (best && total(best) <= total(stop) ? best : stop), null)
}
