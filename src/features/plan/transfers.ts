import { distanceKm } from '../../lib/geo'
import type { Booking, Coords, PlanItem } from '../../lib/types'

/** An airport, a station or where you sleep, at the start or the end of a day. */
export type Terminal = { booking: Booking; name: string; coords: Coords; time: string | null }

/** Farther apart than this, the stop belongs to another place, such as where you change planes. */
const SAME_AREA_KM = 150
/** Closer than this, the stop is the airport itself. */
const SAME_PLACE_KM = 1
/** Closer than this, the stop is the stay itself. */
const SAME_HOUSE_KM = 0.05

/** On a day you change beds: the stay you leave in the morning, and the one you get to in the evening. */
function beds(first: Coords, last: Coords, bookings: Booking[], date: string): { left: Terminal | null; reached: Terminal | null } {
  const stays = bookings.filter((b) => b.kind === 'stay' && b.startDate < b.endDate)
  // With a ticket that day, something far away is reached by that and not from the stop.
  const travels = bookings.some((b) => b.kind !== 'stay' && b.kind !== 'car' && (b.startDate === date || b.endDate === date))
  const bed = (booking: Booking | undefined, time: string | null, stop: Coords): Terminal | null => {
    if (!booking?.coords) return null
    const km = distanceKm(booking.coords, stop)
    return km < SAME_HOUSE_KM || (travels && km > SAME_AREA_KM) ? null : { booking, name: booking.title, coords: booking.coords, time }
  }
  const left = stays.find((b) => b.endDate === date && b.coords)
  const reached = stays.filter((b) => b.startDate === date && b.coords).sort((a, b) => (b.startTime ?? '').localeCompare(a.startTime ?? ''))[0]
  return { left: bed(left, left?.endTime ?? null, first), reached: bed(reached, reached?.startTime ?? null, last) }
}

/** Where you land or wake up before a day's first stop, and where you leave from or sleep after its last. */
export function terminals(items: PlanItem[], bookings: Booking[], date: string): { arrival: Terminal | null; departure: Terminal | null } {
  const stops = items.filter((i) => i.coords)
  const journeys = bookings.filter((b) => b.kind !== 'stay' && b.kind !== 'car')
  const closest = (stop: PlanItem | undefined, ends: { terminal: Terminal; other: Coords | null; fits: boolean }[]) => {
    const at = stop?.coords
    if (!at) return null
    return ends
      .map((end) => ({ ...end, km: distanceKm(at, end.terminal.coords) }))
      .filter(({ km, other, fits }) => fits && km >= SAME_PLACE_KM && km <= SAME_AREA_KM && (!other || km < distanceKm(at, other)))
      .sort((a, b) => a.km - b.km)[0]?.terminal ?? null
  }
  const [first, last] = [stops[0], stops.at(-1)]
  if (!first?.coords || !last?.coords) return { arrival: null, departure: null }
  const { left, reached } = beds(first.coords, last.coords, bookings, date)
  return {
    arrival: closest(first, journeys.flatMap((booking) => (booking.endDate === date && booking.toCoords ? [{
      terminal: { booking, name: booking.to ?? booking.title, coords: booking.toCoords, time: booking.endTime },
      other: booking.fromCoords,
      fits: !first.time || !booking.endTime || first.time >= booking.endTime,
    }] : []))) ?? left,
    departure: closest(last, journeys.flatMap((booking) => (booking.startDate === date && booking.fromCoords ? [{
      terminal: { booking, name: booking.from ?? booking.title, coords: booking.fromCoords, time: booking.startTime },
      other: booking.toCoords,
      fits: !last.time || !booking.startTime || last.time <= booking.startTime,
    }] : []))) ?? reached,
  }
}
