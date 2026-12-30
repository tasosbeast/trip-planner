import { addDays } from '../../lib/dates'
import type { Booking, BookingFile, BookingKind, PlanItem } from '../../lib/types'

export const KIND_LABELS: Record<BookingKind, string> = {
  stay: 'Stay', flight: 'Flight', train: 'Train', bus: 'Bus', ferry: 'Ferry', car: 'Car hire',
}

/** What its two ends are called. */
export function endLabels(kind: BookingKind): { start: string; end: string } {
  if (kind === 'stay') return { start: 'Check in', end: 'Check out' }
  if (kind === 'car') return { start: 'Pick up', end: 'Return' }
  return { start: 'Departs', end: 'Arrives' }
}

export type DayBooking = { booking: Booking; label: string; time: string | null }

/** What happens with each booking on one date, in order of time. */
export function bookingsOnDay(bookings: Booking[], date: string): DayBooking[] {
  const found = bookings.flatMap((booking): (DayBooking & { sort: string })[] => {
    const { kind, startDate, endDate, startTime, endTime } = booking
    if (date < startDate || date > endDate) return []
    const { start, end } = endLabels(kind)
    const entry = (label: string, time: string | null, sort = time) => [{ booking, label, time, sort: sort ?? '99' }]
    if (startDate === endDate) return entry(KIND_LABELS[kind], [startTime, endTime].filter(Boolean).join(' to ') || null, startTime ?? endTime)
    if (date === startDate) return entry(start, startTime)
    // You leave one stay before you get to the next.
    if (date === endDate) return entry(end, endTime && (kind === 'stay' ? `by ${endTime}` : endTime), endTime ?? (kind === 'stay' ? '10' : null))
    return kind === 'stay' ? entry('Staying', null) : []
  })
  return found.sort((a, b) => a.sort.localeCompare(b.sort)).map(({ booking, label, time }) => ({ booking, label, time }))
}

export function newBooking(kind: BookingKind, tripStart: string, tripEnd: string): Booking {
  const nextDay = addDays(tripStart, 1)
  return {
    id: crypto.randomUUID(), kind, title: '',
    startDate: tripStart, startTime: null,
    endDate: kind === 'stay' ? (tripEnd > nextDay ? tripEnd : nextDay) : tripStart, endTime: null,
    from: null, to: null, fromCoords: null, toCoords: null, transferMode: null, address: null, coords: null, bookingRef: null, cost: null, link: null, notes: null, files: [],
  }
}

/** A stop that is a place to sleep, as a stay. One night to begin with, as nobody said how many. */
export function stayFrom(stop: PlanItem, tripStart: string, tripEnd: string): Booking {
  const stay = newBooking('stay', tripStart, tripEnd)
  const { title, address, coords, bookingRef, link, notes } = stop
  const filled = { ...stay, title, address, coords, bookingRef, link, notes, cost: stop.plannedCost, startTime: stop.time }
  if (stop.dayIndex === null) return filled
  const day = addDays(tripStart, stop.dayIndex)
  // There is no night after the last day.
  const startDate = day >= tripEnd && tripEnd > tripStart ? addDays(tripEnd, -1) : day
  return { ...filled, startDate, endDate: addDays(startDate, 1) }
}

export const sortBookings = (bookings: Booking[]) =>
  [...bookings].sort((a, b) =>
    `${a.startDate} ${a.startTime ?? '99'}`.localeCompare(`${b.startDate} ${b.startTime ?? '99'}`))

/** A stay must fit inside the trip. A ticket may cross its first or last midnight. */
export const isOutsideTrip = ({ kind, startDate, endDate }: Booking, tripStart: string, tripEnd: string) =>
  kind === 'stay' ? startDate < tripStart || endDate > tripEnd : endDate < tripStart || startDate > tripEnd

/** A search for how a flight is doing. Only its number is sent, and only when someone follows the link. */
export function flightStatusUrl({ kind, title }: Booking): string | null {
  const number = kind === 'flight' && /(?<![A-Z\d])(?:[A-Z]{2}|[A-Z]\d|\d[A-Z])\s?\d{1,4}(?!\d)/.exec(title.toUpperCase())?.[0]
  if (!number) return null
  return `https://www.google.com/search?${new URLSearchParams({ q: `${number} flight status` }).toString()}`
}

const FILE_TYPES: Record<string, string> = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic',
}
export const FILE_ACCEPT = Object.keys(FILE_TYPES).map((ext) => `.${ext}`).join(',')
const MAX_BYTES = 10 * 1024 * 1024

const extension = (name: string) => name.split('.').pop()?.toLowerCase() ?? ''

/** Why a file cannot be added, or null when it can. */
export function checkFile(file: File): string | null {
  const type = FILE_TYPES[extension(file.name)]
  if (!type || (file.type && file.type !== type)) return `${file.name} is not a PDF or a photo (JPEG, PNG, WebP or HEIC).`
  if (file.size === 0) return `${file.name} is empty.`
  if (file.size > MAX_BYTES) return `${file.name} is larger than 10 MB.`
  return null
}

/** Stored under a random name: the original may hold characters storage refuses, or personal details. */
export function storedFile(tripId: string, file: File): BookingFile & { type: string } {
  const id = crypto.randomUUID()
  const ext = extension(file.name)
  return { id, path: `${tripId}/${id}.${ext}`, name: file.name.slice(-255), size: file.size, type: FILE_TYPES[ext] ?? file.type }
}
