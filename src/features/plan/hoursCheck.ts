import { daysBetween, formatDay } from '../../lib/dates'
import { firstFit, FRESH_DAYS, isKnown, openings, timeOf, weekdayOf, WEEKDAYS, type Opening } from '../../lib/hours'
import type { PlanItem } from '../../lib/types'
import { itemsForDay } from './groupItems'
import { DAY_STARTS, visitLength } from './meals'
import { arrivals, type Times } from './timing'
import type { Leg } from './useLegs'

/** With no visit length of your own, less than this before closing is worth a warning. */
const SHORT_VISIT = 45

/** Places that open and close. */
export const hasHours = (item: PlanItem) => item.type === 'sight' || item.type === 'food' || item.type === 'other'

export type HoursProblem = {
  text: string
  /** Another time that day, HH:MM. */
  time: string | null
  /** The nearest day it would work. */
  day: number | null
}

/** Exactly at this time, with the whole visit before it closes. */
const fits = (open: Opening[], at: number, minutes: number) => firstFit(open, at, minutes) === at

const latestStart = (open: Opening[], minutes: number) =>
  Math.max(-1, ...open.map((o) => Math.min(o.enter, o.to - minutes)).filter((at, i) => at >= (open[i]?.from ?? 0)))

function problemAt(item: PlanItem, date: string, { arrive, isSet }: Times): { text: string; time: string | null } | null {
  const open = openings(item.hours, date)
  if (!open) return null
  if (open.length === 0) {
    const text = item.hours?.closedOn.includes(date) ? `Closed on ${formatDay(date, { day: 'numeric', month: 'long' })}` : `Closed on ${WEEKDAYS[weekdayOf(date)]}s`
    return { text, time: null }
  }
  const minutes = item.visitMinutes ?? SHORT_VISIT
  if (fits(open, arrive, minutes)) return null
  // Estimates that come out early only mean a wait.
  if (!isSet && firstFit(open, arrive, minutes) !== null) return null
  const there = isSet ? `you arrive ${timeOf(arrive)}` : `you get there about ${timeOf(Math.round(arrive / 5) * 5)}`
  const latest = latestStart(open, visitLength(item))
  const last = latest < 0 || !isSet ? null : timeOf(Math.floor(latest / 5) * 5)
  const now = open.find((o) => arrive >= o.from && arrive < o.to)
  if (now && arrive > now.enter) return { text: `Last entry ${timeOf(now.enter)}, and ${there}`, time: last }
  if (now) {
    const left = now.to - arrive
    const planned = item.visitMinutes === null ? '' : `, and you plan ${item.visitMinutes} min`
    return { text: `Closes ${timeOf(now.to)}, ${isSet ? '' : 'about '}${left} min after you arrive${planned}`, time: last }
  }
  const next = open.find((o) => o.from > arrive)
  if (next) return { text: `Opens ${timeOf(next.from)}, and ${there}`, time: timeOf(next.from) }
  return { text: `Closes ${timeOf(Math.max(...open.map((o) => o.to)))}, and ${there}`, time: last }
}

/** What does not work with the opening hours that are known. */
export function hoursProblems(items: PlanItem[], legs: Leg[], dates: string[]): Map<string, HoursProblem> {
  const problems = new Map<string, HoursProblem>()
  dates.forEach((date, index) => {
    const stops = itemsForDay(items, index)
    if (!stops.some((i) => isKnown(i.hours))) return
    const times = arrivals(stops, legs.filter((l) => l.day === index), date)
    for (const item of stops) {
      const time = times.get(item.id)
      const problem = time && hasHours(item) ? problemAt(item, date, time) : null
      if (!time || !problem) continue
      const others = dates.flatMap((other, day) => {
        const open = day === index ? null : openings(item.hours, other)
        const works = open && (item.time ? fits(open, time.arrive, item.visitMinutes ?? SHORT_VISIT) : firstFit(open, DAY_STARTS, visitLength(item)) !== null)
        return works ? [day] : []
      })
      const day = others.sort((a, b) => Math.abs(a - index) - Math.abs(b - index) || b - a)[0] ?? null
      problems.set(item.id, { ...problem, day, text: item.hours?.checkedOn ? problem.text : `${problem.text} (hours not confirmed)` })
    }
  })
  return problems
}

export type ToCheck = { item: PlanItem; why: string }

/** Stops on a day whose hours nobody confirmed, or not lately. */
export function hoursToCheck(items: PlanItem[], dates: string[], today: string): ToCheck[] {
  const [first = '', last = ''] = [dates[0], dates.at(-1)]
  const isSoon = today <= last && daysBetween(today, first) <= FRESH_DAYS
  return dates.flatMap((date, index) => {
    if (date < today && today <= last) return []
    return itemsForDay(items, index).filter(hasHours).flatMap((item): ToCheck[] => {
      const { hours } = item
      const checked = hours?.checkedOn
      if (!checked) return [{ item, why: isKnown(hours) ? 'From OpenStreetMap, not confirmed' : 'Not known' }]
      if (openings(hours, date) === null) return [{ item, why: `Not known for ${WEEKDAYS[weekdayOf(date)]}` }]
      if (isSoon && daysBetween(checked, today) > FRESH_DAYS) return [{ item, why: `Confirmed ${formatDay(checked, { day: 'numeric', month: 'long' })}, worth another look` }]
      return []
    })
  })
}
