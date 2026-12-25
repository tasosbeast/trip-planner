import { addDays, daysBetween, today } from '../../lib/dates'
import type { Booking, BookingKind, Coords, PlanItem, TravelMode, Trip } from '../../lib/types'
import { itemsForDay } from '../plan/groupItems'
import { arrivals } from '../plan/hoursCheck'
import { clock, visitLength } from '../plan/meals'
import { suggestMode } from '../plan/planOps'
import { minutesOnTheWay } from '../plan/timing'
import type { Leg } from '../plan/useLegs'

const MIDNIGHT = 1440
const EARLY = clock('05:00')
/** Minutes to be there before it leaves. */
export const BE_EARLY: Partial<Record<BookingKind, number>> = { flight: 120, ferry: 30, train: 15, bus: 15 }

export type Way = { minutes: number; mode: TravelMode | null; fromName: string; /** Along real roads or lines. */ isMeasured: boolean }

/** A stop, or something that leaves today. Times are minutes after the midnight the day started with. */
export type Step = {
  id: string
  title: string
  /** When it starts, and whether that is a set time or an estimate. */
  at: number
  isSet: boolean
  until: number
  /** When to be there: earlier than it starts for a flight. */
  beThere: number
  way: Way | null
  coords: Coords | null
} & ({ item: PlanItem; booking?: undefined } | { booking: Booking; item?: undefined })

const isStay = (b: Booking) => b.kind === 'stay'
export const staysOn = (bookings: Booking[], date: string) => bookings.filter((b) => isStay(b) && b.startDate <= date && b.endDate > date)

/** What the day holds, in the order of the plan, with what leaves that day in between. */
export function daySteps(trip: Pick<Trip, 'items' | 'bookings'>, legs: Leg[], day: number, date: string): Step[] {
  const items = itemsForDay(trip.items, day)
  const times = arrivals(items, legs, date)
  // The day starts where you slept, when the plan does not say otherwise.
  const bed = trip.bookings.find((b) => isStay(b) && b.coords && b.startDate < date && b.endDate >= date)
  const wayTo = (leg: Leg | undefined, coords: Coords | null, isFirst: boolean): Way | null => {
    if (leg && (leg.mode || leg.arrival?.booking.kind !== 'stay')) return { minutes: Math.round(minutesOnTheWay(leg)), mode: leg.mode, fromName: leg.fromName, isMeasured: !!leg.route && !!leg.mode }
    if (!isFirst || !bed?.coords || !coords) return null
    const mode = suggestMode(bed.coords, coords)
    return { minutes: Math.round(minutesOnTheWay({ from: bed.coords, to: coords, route: null, mode })), mode, fromName: bed.title, isMeasured: false }
  }
  const first = items.find((i) => i.coords)
  const steps = items.map((item): Step => {
    const { arrive = 0, isSet = false } = times.get(item.id) ?? {}
    return {
      id: item.id, title: item.title, item, coords: item.coords, at: arrive, isSet, until: arrive + visitLength(item), beThere: arrive,
      way: wayTo(legs.find((l) => l.id === item.id), item.coords, item === first),
    }
  })
  const leaving = trip.bookings
    .flatMap((b) => (BE_EARLY[b.kind] !== undefined && b.startDate === date && b.startTime ? [{ booking: b, at: clock(b.startTime) }] : []))
    .sort((a, b) => a.at - b.at)
  for (const { booking, at } of leaving) {
    const lands = booking.endDate === date && booking.endTime ? clock(booking.endTime) : MIDNIGHT
    const index = steps.findIndex((s) => s.at > at)
    steps.splice(index < 0 ? steps.length : index, 0, {
      id: booking.id, title: booking.title, booking, coords: booking.fromCoords, at, isSet: true, until: Math.max(at, lands),
      beThere: at - (BE_EARLY[booking.kind] ?? 0),
      way: wayTo(legs.find((l) => l.departure?.booking.id === booking.id), booking.fromCoords, !steps.slice(0, index < 0 ? undefined : index).some((s) => s.coords)),
    })
  }
  return steps
}

export type Now = { day: number; date: string; /** Past 1440 when the evening before is not over yet. */ minute: number }

/** The day of the trip you are on, or null when you are not. */
export function dayNow(trip: Pick<Trip, 'items' | 'bookings' | 'startDate' | 'endDate'>, now: Date): Now | null {
  const minute = now.getHours() * 60 + now.getMinutes()
  const date = today(now)
  const inTrip = (d: string) => d >= trip.startDate && d <= trip.endDate
  const before = addDays(date, -1)
  if (minute < EARLY && inTrip(before)) {
    const day = daysBetween(trip.startDate, before)
    if (daySteps(trip, [], day, before).some((s) => s.item?.time && s.until > minute + MIDNIGHT)) return { day, date: before, minute: minute + MIDNIGHT }
  }
  return inTrip(date) ? { day: daysBetween(trip.startDate, date), date, minute } : null
}

export type Where = { earlier: Step[]; current: Step | null; next: Step | null; later: Step[] }

/** Goes by the clock and the plan alone. Where you really are is not known. */
export function whereInDay(steps: Step[], minute: number): Where {
  const started = steps.findLastIndex((s) => s.at <= minute)
  const last = steps[started]
  const current = last && minute < last.until ? last : null
  return { earlier: steps.slice(0, current ? started : started + 1), current, next: steps[started + 1] ?? null, later: steps.slice(started + 2) }
}

export type Leave =
  | { kind: 'by'; /** Minutes, on the five minutes before. */ at: number; isSet: boolean }
  /** It is time, or past it. */
  | { kind: 'now'; arrive: number; isLate: boolean }

/** When to set off. null when the way there is not known. */
export function leaveFor(step: Step, minute: number): Leave | null {
  if (!step.way) return null
  const at = Math.floor((step.beThere - step.way.minutes) / 5) * 5
  if (minute < at) return { kind: 'by', at, isSet: step.isSet }
  const arrive = minute + step.way.minutes
  return { kind: 'now', arrive, isLate: step.isSet && arrive > step.beThere }
}
