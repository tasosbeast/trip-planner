import { formatDay, tripDays } from '../../lib/dates'
import { clock } from '../plan/meals'
import type { Booking, Trip } from '../../lib/types'
import { bookingsOnDay, type DayBooking } from '../bookings/bookingOps'
import { itemsForDay } from '../plan/groupItems'
import { overlaps } from '../plan/timing'
import type { Leg } from '../plan/useLegs'
import { daySteps } from '../today/steps'

const DAY = 1440
/** Shorter than this there is no room for its name, so it takes this much. */
const LEAST = 30
export const DAYS_A_WEEK = 7

export type Entry = {
  id: string
  title: string
  booking: Booking | null
  /** What to say about the time, where the start alone is not enough. */
  when?: string
  /** Minutes after midnight. */
  at: number
  until: number
  /** A time you or a ticket gave, not an estimate. */
  isSet: boolean
  /** What it falls together with, for a time that is too soon. */
  overlaps?: string | undefined
  /** Its place among entries at the same time, and how many share the width. */
  lane: number
  lanes: number
}
export type CalendarDay = { index: number; date: string; /** Where you sleep, and what has no time. */ top: DayBooking[]; entries: Entry[] }
/** Whole hours, in minutes after midnight. */
export type Hours = { from: number; to: number }

type Bare = Omit<Entry, 'lane' | 'lanes'>

/** Puts what overlaps side by side. */
export function sideBySide(entries: Bare[]): Entry[] {
  const sorted = [...entries].sort((a, b) => a.at - b.at || b.until - a.until)
  const done: Entry[] = []
  let group: (Bare & { lane: number })[] = []
  let ends: number[] = []
  const close = () => {
    done.push(...group.map((e) => ({ ...e, lanes: ends.length })))
    group = []
    ends = []
  }
  for (const entry of sorted) {
    if (ends.every((end) => end <= entry.at)) close()
    const free = ends.findIndex((end) => end <= entry.at)
    const lane = free < 0 ? ends.length : free
    ends[lane] = Math.max(entry.until, entry.at + LEAST)
    group.push({ ...entry, lane })
  }
  close()
  return done
}

/** What leaves and lands on a date, by the local clocks of both places. */
function journeysOn(bookings: Booking[], date: string): Bare[] {
  return bookings.flatMap((booking): Bare[] => {
    const { id, kind, title, startDate, startTime, endDate, endTime } = booking
    if (kind === 'stay' || kind === 'car') return []
    const base = { id, title, booking, isSet: true }
    if (date === startDate && startTime) {
      const at = clock(startTime)
      const lands = endTime && (endDate > date ? `, arrives ${formatDay(endDate, { weekday: 'short' })} ${endTime}` : ` to ${endTime}`)
      const until = endDate > date ? DAY : endTime ? clock(endTime) : at
      // Flying west you can land before you left.
      return [{ ...base, at, until: Math.max(until, Math.min(at + LEAST, DAY)), when: `${startTime}${lands ?? ''}` }]
    }
    if (date === endDate && endTime) return [{ ...base, at: startDate < date && startTime ? 0 : Math.max(clock(endTime) - LEAST, 0), until: Math.max(clock(endTime), LEAST), when: `Arrives ${endTime}` }]
    return []
  })
}

export function calendarDays(trip: Pick<Trip, 'items' | 'bookings' | 'startDate' | 'endDate'>, legs: Leg[]): CalendarDay[] {
  return tripDays(trip.startDate, trip.endDate).map((date, index) => {
    const journeys = journeysOn(trip.bookings, date)
    const ways = legs.filter((l) => l.day === index)
    const tight = overlaps(itemsForDay(trip.items, index), ways, date)
    const stops = daySteps(trip, ways, index, date).flatMap((s): Bare[] => {
      if (!s.item) return []
      const at = s.isSet ? s.at : Math.round(s.at / 5) * 5
      return [{ id: s.id, title: s.title, booking: null, at, until: at + s.until - s.at, isSet: s.isSet, overlaps: tight.get(s.id)?.text }]
    })
    const shown = new Set(journeys.map((j) => j.id))
    return { index, date, top: bookingsOnDay(trip.bookings, date).filter((b) => !shown.has(b.booking.id)), entries: sideBySide([...stops, ...journeys]) }
  })
}

const hour = (minutes: number, round: (n: number) => number) => round(minutes / 60) * 60

/** The same hours for every day, so any days can stand side by side. */
export function hoursShown(days: CalendarDay[]): Hours {
  const all = days.flatMap((d) => d.entries)
  return {
    from: hour(Math.min(clock('09:00'), ...all.map((e) => e.at)), Math.floor),
    to: hour(Math.max(clock('20:00'), ...all.map((e) => Math.max(e.until, e.at + LEAST))), Math.ceil),
  }
}

/** Rows of seven days, so any trip fits a screen and a page. */
export const calendarWeeks = (days: CalendarDay[]): CalendarDay[][] =>
  Array.from({ length: Math.ceil(days.length / DAYS_A_WEEK) }, (_, i) => days.slice(i * DAYS_A_WEEK, (i + 1) * DAYS_A_WEEK))
