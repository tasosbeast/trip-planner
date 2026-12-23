import { tripDays } from '../../lib/dates'
import type { TripSummary } from '../../lib/types'

export type Portion = 'full' | 'half'
/** Leave by date, YYYY-MM-DD. */
export type Leave = Record<string, Portion>
type Dates = Pick<TripSummary, 'startDate' | 'endDate'>

/** The days of a month in weeks from Monday, with null before the 1st. */
export function monthCells(year: number, month: number): (string | null)[] {
  const first = `${year}-${String(month + 1).padStart(2, '0')}-01`
  const last = new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10)
  const offset = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7
  return [...Array.from({ length: offset }, () => null), ...tripDays(first, last)]
}

export const isWeekend = (date: string) => [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay())

export const inYear = (trip: Dates, year: number) => trip.startDate <= `${year}-12-31` && trip.endDate >= `${year}-01-01`

/** Working days of a trip with no leave, or only half a day of it. */
export function daysWithoutLeave(trip: Dates, holidays: ReadonlySet<string>, leave: Leave): string[] {
  return tripDays(trip.startDate, trip.endDate).filter((d) => !isWeekend(d) && !holidays.has(d) && leave[d] !== 'full')
}

export const leaveTotal = (dates: string[], leave: Leave) =>
  dates.reduce((sum, d) => sum + (leave[d] === 'full' ? 1 : leave[d] === 'half' ? 0.5 : 0), 0)

export const leaveInYear = (leave: Leave, year: number) => leaveTotal(Object.keys(leave).filter((d) => d.startsWith(`${year}-`)), leave)

/** A year without its own number uses the latest one before it. */
export function allowanceFor(allowances: Record<number, number>, year: number): { days: number; from: number } | null {
  const from = Object.keys(allowances).map(Number).filter((y) => y <= year).sort((a, b) => b - a)[0]
  const days = from === undefined ? undefined : allowances[from]
  return from === undefined || days === undefined ? null : { days, from }
}

/** Reads "25" or "22,5". Null when it is not a number of whole or half days. */
export function parseDays(text: string): number | null {
  const days = /^\d{1,3}(?:[.,][05])?$/.test(text.trim()) ? Number(text.trim().replace(',', '.')) : NaN
  return days <= 366 ? days : null
}

export const nextPortion = (now: Portion | undefined): Portion | null => (now === undefined ? 'full' : now === 'full' ? 'half' : null)
