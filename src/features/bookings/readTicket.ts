import { airportLabel, plain, type Airport } from '../../lib/airports'
import { addDays } from '../../lib/dates'
import type { Booking } from '../../lib/types'

/** What a ticket says. Anything not found is left out, never guessed. */
export type Found = Partial<Pick<Booking,
  'title' | 'bookingRef' | 'startDate' | 'startTime' | 'endDate' | 'endTime' | 'from' | 'to' | 'fromCoords' | 'toCoords'>>

const MONTHS = [
  ['jan', 'ιαν'], ['feb', 'φεβ'], ['mar', 'μαρ'], ['apr', 'απρ'], ['may', 'μαι', 'μαϊ'], ['jun', 'ιουν'],
  ['jul', 'ιουλ'], ['aug', 'αυγ'], ['sep', 'σεπ'], ['oct', 'οκτ'], ['nov', 'νοε'], ['dec', 'δεκ'],
]
const MONTH = `(${MONTHS.flat().join('|')})\\p{L}*\\.?`
/** Dates may lie this many days outside the trip: people fly the night before. */
const SLACK_DAYS = 3

type Spot<T> = { value: T; at: number }

/** Dates in or near the trip, in reading order. This also drops birth dates and dates of issue. */
function findDates(text: string, tripStart: string, tripEnd: string): Spot<string>[] {
  const [first, last] = [addDays(tripStart, -SLACK_DAYS), addDays(tripEnd, SLACK_DAYS)]
  const years = [...new Set([first.slice(0, 4), last.slice(0, 4)])]
  const lower = plain(text)
  const spots: Spot<string>[] = []
  const add = (at: number, year: string | undefined, month: number, day: string) => {
    const candidates = year ? [year.length === 2 ? `20${year}` : year] : years
    for (const y of candidates) {
      const date = `${y}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`
      if (month >= 1 && month <= 12 && Number(day) >= 1 && Number(day) <= 31 && date >= first && date <= last) {
        spots.push({ value: date, at })
        return
      }
    }
  }
  const month = (word = '') => MONTHS.findIndex((names) => names.includes(word)) + 1
  for (const m of lower.matchAll(new RegExp(`(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?[\\s./-]*${MONTH}(?:[\\s,./-]*(\\d{4}|\\d{2})(?![\\d:]))?`, 'gu'))) add(m.index, m[3], month(m[2]), m[1] ?? '')
  for (const m of lower.matchAll(new RegExp(`(?<!\\p{L})${MONTH}\\s*(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})`, 'gu'))) add(m.index, m[3], month(m[1]), m[2] ?? '')
  for (const m of lower.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g)) add(m.index, m[1], Number(m[2]), m[3] ?? '')
  // Day first, as European tickets write it.
  for (const m of lower.matchAll(/(?<!\d)(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})(?!\d)/g)) add(m.index, m[3], Number(m[2]), m[1] ?? '')
  return spots.sort((a, b) => a.at - b.at)
}

/** Clock times, without those for boarding, bags or check-in desks. */
function findTimes(text: string): Spot<string>[] {
  return [...text.matchAll(/(?<![\d:.])([01]?\d|2[0-3]):([0-5]\d)(?::\d{2})?(?!\d)\s*([ap])?\.?(m)?\b/gi)].flatMap((m) => {
    const before = plain(text.slice(Math.max(0, m.index - 30), m.index)).split(/\d{1,2}:\d{2}|\n/).pop() ?? ''
    if (/board|gate|bag|check.?in|desk|επιβιβ|πυλη|print|issued/.test(before)) return []
    let hour = Number(m[1])
    if (m[3] && m[4]) hour = (hour % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0)
    return [{ value: `${String(hour).padStart(2, '0')}:${m[2]}`, at: m.index }]
  })
}

/** The first one within reach after a label. */
function after<T>(spots: Spot<T>[], text: string, label: RegExp, reach = 60): T | undefined {
  for (const m of plain(text).matchAll(new RegExp(label.source, 'g'))) {
    const end = m.index + m[0].length
    const spot = spots.find((s) => s.at >= end && s.at - end <= reach)
    if (spot) return spot.value
  }
  return undefined
}

function findRef(text: string): string | undefined {
  const label = /(?:booking|reservation|confirmation|record locator|pnr|κωδικ\S* κρατησ\S*|αριθμ\S* κρατησ\S*)/g
  for (const m of plain(text).matchAll(label)) {
    const near = text.slice(m.index + m[0].length, m.index + m[0].length + 50)
    // A whole word of capitals needs exactly six letters, which every airline code has.
    const ref = [...near.matchAll(/(?<![\p{L}\d])(?=[A-Z\d]*\d)[A-Z\d]{5,12}(?![\p{L}\d])|(?<![\p{L}\d])[A-Z]{6}(?![\p{L}\d])/gu)]
      .map(([word]) => word)
      .find((word) => !['NUMBER', 'STATUS', 'TICKET', 'FLIGHT', 'AGENCY', 'ONLINE'].includes(word))
    if (ref) return ref
  }
  return undefined
}

function findRoute(text: string, byCode: Map<string, Airport>): [Airport, Airport] | null {
  const known = (code: string | undefined) => byCode.get(code ?? '')
  for (const m of text.matchAll(/\b([A-Z]{3})\b\s*(?:-|–|—|→|>|\/|to|\s)\s*\b([A-Z]{3})\b/g)) {
    const [from, to] = [known(m[1]), known(m[2])]
    // Three capitals are often just a word, so the city or a clear separator must back them up.
    if (from && to && from !== to && (/[-–—→>/]|to/.test(m[0].slice(3, -3)) || mentions(text, from) || mentions(text, to))) return [from, to]
  }
  const found = [...text.matchAll(/\(([A-Z]{3})\)|\b([A-Z]{3})\b/g)].flatMap((m) => {
    const airport = known(m[1] ?? m[2])
    return airport && (m[1] || mentions(text, airport)) ? [airport] : []
  })
  const to = found.find((a) => a !== found[0])
  return found[0] && to ? [found[0], to] : null
}

const mentions = (text: string, { city }: Airport) => city.length > 2 && plain(text).includes(plain(city))

/** Flight numbers: those after the word "flight", or else ones that share a line or a neighbour with a route or time. */
function findFlights(text: string): Spot<string>[] {
  const code = '((?:[A-Z]{2}|[A-Z]\\d|\\d[A-Z]))\\s?0*(\\d{1,4})(?![\\d:/.,]\\d|\\d|\\p{L})'
  const labelled = [...text.matchAll(new RegExp(`(?:flight|flt|πτήση|πτηση|ΠΤΗΣΗ)[^\\n\\d]{0,20}?(?<![\\p{L}\\d])${code}`, 'giu'))]
  const matches = labelled.length > 0 ? labelled : [...text.matchAll(new RegExp(`(?<![\\p{L}\\d])${code}`, 'gu'))]
    .filter((m) => (m[2]?.length ?? 0) >= 2 && /\d{1,2}:\d{2}|\b[A-Z]{3}\b\s*\W?\s*\b[A-Z]{3}\b/.test(line(text, m.index)))
  const seen = new Set<string>()
  return matches.flatMap((m) => {
    const value = `${m[1]?.toUpperCase()} ${m[2]}`
    if (seen.has(value)) return []
    seen.add(value)
    return [{ value, at: m.index }]
  })
}

const lineStart = (text: string, at: number) => text.lastIndexOf('\n', at - 1) + 1
const line = (text: string, at: number) => text.slice(lineStart(text, at)).split('\n', 1)[0] ?? ''

/** Some tickets print the date above each flight, others beside it. */
function linesAbove(text: string, at: number, dates: Spot<string>[]): number {
  let start = lineStart(text, at)
  if (dates.some((d) => d.at >= start && d.at < start + line(text, at).length)) return 0
  for (let above = 1; above <= 3 && start > 0; above++) {
    start = lineStart(text, start - 1)
    if (dates.some((d) => d.at >= start && d.at < start + line(text, start).length)) return above
  }
  return 0
}

function readFlight(text: string, title: string, byCode: Map<string, Airport>, tripStart: string, tripEnd: string): Found {
  const dates = findDates(text, tripStart, tripEnd)
  const times = findTimes(text)
  const route = findRoute(text, byCode)
  const startTime = after(times, text, /depart\w*|αναχωρηση/, 40) ?? times[0]?.value
  const endTime = after(times, text, /arriv\w*|αφιξη/, 40) ?? times.find((t) => t.value !== startTime && t.at > (times[0]?.at ?? 0))?.value
  const startDate = after(dates, text, /depart\w*|αναχωρηση/, 30) ?? dates[0]?.value
  const nextDay = /\+\s?1\b/.test(text) || (startTime && endTime && endTime < startTime)
  const landed = after(dates, text, /arriv\w*|αφιξη/, 30)
  const endDate = landed && startDate && landed >= startDate ? landed : startDate && (nextDay ? addDays(startDate, 1) : startDate)
  return {
    title,
    ...(startDate && endDate && { startDate, endDate }),
    ...(startTime && { startTime }),
    ...(endTime && { endTime }),
    ...(route && { from: airportLabel(route[0]), fromCoords: route[0].coords, to: airportLabel(route[1]), toCoords: route[1].coords }),
  }
}

/** Every flight in the text of a ticket, in the order it is printed. */
export function readTickets(text: string, airports: Airport[], tripStart: string, tripEnd: string): Found[] {
  const byCode = new Map(airports.map((a) => [a.code, a]))
  const flights = findFlights(text)
  const bookingRef = findRef(text)
  const ref = bookingRef ? { bookingRef } : {}
  const [first] = flights
  if (!first) return []
  if (flights.length === 1) return [{ ...readFlight(text, first.value, byCode, tripStart, tripEnd), ...ref }]
  const above = linesAbove(text, first.at, findDates(text, tripStart, tripEnd))
  const starts = flights.map(({ at }) => {
    let start = lineStart(text, at)
    for (let i = 0; i < above && start > 0; i++) start = lineStart(text, start - 1)
    return start
  })
  return flights.map(({ value }, i) => ({ ...readFlight(text.slice(starts[i], starts[i + 1]), value, byCode, tripStart, tripEnd), ...ref }))
}

/** The dates, times and reference of a hotel booking. */
export function readStay(text: string, tripStart: string, tripEnd: string): Found {
  const dates = findDates(text, tripStart, tripEnd)
  // Check-in times are exactly what is wanted here, so hide the label that would exclude them.
  const times = findTimes(text.replace(/check.?in/gi, (label) => ' '.repeat(label.length)))
  const arrive = /check.?in|arrival|αφιξη/
  const leave = /check.?out|departure|αναχωρηση/
  const startDate = after(dates, text, arrive)
  const endDate = after(dates, text, leave)
  const [startTime, endTime] = [after(times, text, arrive), after(times, text, leave)]
  const bookingRef = findRef(text)
  return {
    ...(startDate && endDate && endDate > startDate && {
      startDate, endDate, ...(startTime && { startTime }), ...(endTime && { endTime }),
    }),
    ...(bookingRef && { bookingRef }),
  }
}
