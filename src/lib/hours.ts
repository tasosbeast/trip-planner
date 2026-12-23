/** From and to as HH:MM. An end at or before the start is on the next day, so 00:00 to 00:00 is a whole day. */
export type Stretch = [from: string, to: string]

/** Local times at the place. */
export type OpeningHours = {
  /** Monday first. An empty day is closed, null is not known. */
  week: (Stretch[] | null)[]
  /** Latest time they let you in, HH:MM. */
  lastEntry: string | null
  /** Dates it is closed besides the week, YYYY-MM-DD. */
  closedOn: string[]
  /** What the week cannot say, such as public holidays. */
  note: string | null
  /** When somebody on the trip confirmed it. null came from OpenStreetMap and nobody looked yet. */
  checkedOn: string | null
}

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
const DAY = 24 * 60
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

export const noHours = (): OpeningHours => ({ week: WEEKDAYS.map(() => null), lastEntry: null, closedOn: [], note: null, checkedOn: null })
export const isKnown = (hours: OpeningHours | null) => !!hours?.week.some((day) => day !== null)

/** Reads what is stored defensively, since anyone on the trip can write it. */
export function parseStored(json: unknown): OpeningHours | null {
  const value = json as Partial<Record<keyof OpeningHours, unknown>> | null
  if (!value || !Array.isArray(value.week) || value.week.length !== 7) return null
  const isTime = (t: unknown): t is string => typeof t === 'string' && TIME.test(t)
  const isDate = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d)
  const week = value.week.map((day: unknown) =>
    Array.isArray(day) && day.every((s) => Array.isArray(s) && s.length === 2 && s.every(isTime)) ? (day as Stretch[]) : null)
  return {
    week,
    lastEntry: isTime(value.lastEntry) ? value.lastEntry : null,
    closedOn: Array.isArray(value.closedOn) ? value.closedOn.filter(isDate) : [],
    note: typeof value.note === 'string' ? value.note : null,
    checkedOn: isDate(value.checkedOn) ? value.checkedOn : null,
  }
}

export const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
export const timeOf = (minutes: number) => {
  const m = ((Math.round(minutes) % DAY) + DAY) % DAY
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
/** Monday is 0. */
export const weekdayOf = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7

/** Open stretches of one date in minutes after its midnight, the latest entry included. null is not known. */
export type Opening = { from: number; to: number; /** Latest start of a visit. */ enter: number }
export function openings(hours: OpeningHours | null, date: string): Opening[] | null {
  if (!hours) return null
  if (hours.closedOn.includes(date)) return []
  const day = hours.week[weekdayOf(date)]
  if (!day) return null
  const last = hours.lastEntry === null ? null : minutesOf(hours.lastEntry)
  const found = day.map(([a, b]): Opening => {
    const from = minutesOf(a)
    const to = minutesOf(b) <= from ? minutesOf(b) + DAY : minutesOf(b)
    const entry = last === null ? to : last < from ? last + DAY : last
    return { from, to, enter: Math.min(to, entry) }
  }).sort((a, b) => a.from - b.from)
  // Last entry belongs to the end of the day, and says nothing about the closing before a lunch break.
  return found.map((o, i) => (i < found.length - 1 && o.enter < o.to ? { ...o, enter: o.to } : o))
}

/** The earliest start, from a given time on, that leaves enough time inside. null when there is none. */
export function firstFit(open: Opening[], from: number, minutes: number): number | null {
  for (const o of open) {
    const start = Math.max(from, o.from)
    // A visit longer than the place is ever open still fits when you are there from the start.
    if (start <= o.enter && start + Math.min(minutes, o.to - o.from) <= o.to) return start
  }
  return null
}

/** One day in words. */
export function dayText(day: Stretch[] | null | undefined): string {
  if (!day) return 'Not known'
  if (day.length === 0) return 'Closed'
  if (day.some(([from, to]) => from === to)) return 'Open all day'
  return day.map(([from, to]) => `${from} to ${to}`).join(' and ')
}

/** Checked longer ago than this is worth another look right before the trip. */
export const FRESH_DAYS = 30
