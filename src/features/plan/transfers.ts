import { distanceKm } from '../../lib/geo'
import type { Booking, Coords, PlanItem } from '../../lib/types'

/** An airport or station at the start or the end of a day. */
export type Terminal = { booking: Booking; name: string; coords: Coords; time: string | null }

/** Farther apart than this, the stop belongs to another place, such as where you change planes. */
const SAME_AREA_KM = 150
/** Closer than this, the stop is the airport itself. */
const SAME_PLACE_KM = 1

/** Where you land before a day's first stop, and where you leave from after its last. */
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
  return {
    arrival: closest(first, journeys.flatMap((booking) => (booking.endDate === date && booking.toCoords ? [{
      terminal: { booking, name: booking.to ?? booking.title, coords: booking.toCoords, time: booking.endTime },
      other: booking.fromCoords,
      fits: !first?.time || !booking.endTime || first.time >= booking.endTime,
    }] : []))),
    departure: closest(last, journeys.flatMap((booking) => (booking.startDate === date && booking.fromCoords ? [{
      terminal: { booking, name: booking.from ?? booking.title, coords: booking.fromCoords, time: booking.startTime },
      other: booking.toCoords,
      fits: !last?.time || !booking.startTime || last.time <= booking.startTime,
    }] : []))),
  }
}
