import { distanceKm } from '../../lib/geo'
import { firstFit, openings, timeOf } from '../../lib/hours'
import { formatMinutes, travelMinutes } from '../../lib/travelTime'
import type { PlanItem } from '../../lib/types'
import { clock, DAY_STARTS, MEALS, visitLength } from './meals'
import { legTime, type Leg } from './useLegs'

/** Minutes on the way. With no transport chosen, on foot when it is near and by bus when it is not. */
export function minutesOnTheWay({ from, to, route, mode }: Pick<Leg, 'from' | 'to' | 'route' | 'mode'>): number {
  if (mode) return legTime({ from, to, route }, mode).minutes
  const km = distanceKm(from, to)
  return travelMinutes(km, km <= 1.5 ? 'walk' : 'bus')
}

const MIDNIGHT = 1440
const LATE = clock('18:00')
const EARLY = clock('05:00')
const AFTER_LANDING = 60
const LAST_LUNCH = clock('15:00')

export type Earliest = {
  /** Minutes after midnight of the day it starts on, so it can pass 1440. */
  at: number
  /** What it is made of, like "60 min at the museum and 4 min on the way". */
  why: string
  /** When you will probably be there, where the stops before it have no length of their own and take the usual time. */
  likely?: { at: number; why: string } | undefined
}

const listed = (parts: string[]) => [parts.slice(0, -1).join(', '), ...parts.slice(-1)].filter(Boolean).join(' and ')

/** The time of a stop. A bar at 01:00 after a dinner is still the same evening. */
export const minuteOf = (time: string, after: number) => {
  const at = clock(time)
  return at < EARLY && after >= LATE ? at + MIDNIGHT : at
}

export type Times = {
  arrive: number
  /** Your own time, not an estimate. */
  isSet: boolean
  /** When you would be here if it had no time, after everything before it is over. */
  reach: number
  /** The stop before it that ends last. */
  after: Span | null
  /** One before it that is still going on at your own time. */
  clash: Span | null
}
type Span = { item: PlanItem; from: number; until: number; isSet: boolean }

/** To the nearest five minutes, as estimates are shown. */
const near = (minutes: number) => Math.round(minutes / 5) * 5

/** When you get to each stop of a day: your own times, and estimates in between. The calendar shows these. */
export function arrivals(items: PlanItem[], legs: Leg[], date: string): Map<string, Times> {
  const times = new Map<string, Times>()
  const landing = legs.find((l) => l.arrival)
  // From your bed you set off early enough, so only a landing holds up the day.
  const lands = landing?.arrival?.booking.kind === 'stay' ? undefined : landing?.arrival?.booking
  let free = lands?.endTime && lands.endDate === date ? Math.max(DAY_STARTS, clock(lands.endTime) + AFTER_LANDING) : DAY_STARTS
  let hadLunch = items.some((i) => i.type === 'food' && i.time && clock(i.time) <= MEALS.lunch.to)
  const before: Span[] = []
  for (const item of items) {
    const leg = legs.find((l) => l.id === item.id)
    const travel = leg && leg.arrival?.booking.kind !== 'stay' ? minutesOnTheWay(leg) : 0
    let arrive = item.time ? minuteOf(item.time, free) : free + travel
    if (!item.time && item.type === 'food') {
      arrive = Math.max(arrive, !hadLunch && arrive <= LAST_LUNCH ? MEALS.lunch.from : MEALS.dinner.from)
      hadLunch = true
    }
    const until = arrive + visitLength(item)
    const byEnd = before.toSorted((a, b) => b.until - a.until)
    const after = byEnd[0] ?? null
    const clash = item.time ? byEnd.find((b) => near(b.until) > arrive && b.from < until) ?? null : null
    times.set(item.id, { arrive, isSet: item.time !== null, reach: Math.max(free, after?.until ?? 0) + travel, after, clash })
    const open = openings(item.hours, date)
    // You wait at the door when you are early.
    free = (open && firstFit(open, arrive, 0) || arrive) + visitLength(item)
    before.push({ item, from: arrive, until, isSet: item.time !== null && item.visitMinutes !== null })
  }
  return times
}

/** About when you get to the stops without a time of their own, as the calendar shows them. */
export function guesses(items: PlanItem[], legs: Leg[], date: string): Map<string, string> {
  return new Map([...arrivals(items, legs, date)].flatMap(([id, { arrive, isSet }]) => (isSet ? [] : [[id, timeOf(near(arrive))]])))
}

/**
 * The soonest you can be at each stop of a day: when you get to the ones before it, how long you
 * said you stay there, and the way. A stay you did not fill in is not guessed, so it counts as nothing.
 * What is likely does use the usual length, as the calendar does.
 */
export function earliestTimes(items: PlanItem[], legs: Leg[], date: string): Map<string, Earliest> {
  const times = new Map<string, Earliest>()
  const estimates = arrivals(items, legs, date)
  let from: { at: number; parts: string[] } | null = null
  for (const item of items) {
    const leg = legs.find((l) => l.id === item.id && !l.arrival)
    if (from) {
      const way = leg ? Math.round(minutesOnTheWay(leg)) : 0
      from = { at: from.at + way, parts: way > 0 ? [...from.parts, `${formatMinutes(way)} on the way`] : from.parts }
      if (from.parts.length > 0) times.set(item.id, { at: from.at, why: listed(from.parts), likely: likelyAt(from.at, way, estimates.get(item.id)) })
    }
    const stay = item.visitMinutes ?? 0
    const parts = stay > 0 ? [`${formatMinutes(stay)} at ${item.title}`] : []
    // Your own time starts the count again, unless you cannot be there by then.
    const set: number | null = item.time ? minuteOf(item.time, from?.at ?? 0) : null
    if (set !== null && set >= (from?.at ?? 0)) from = { at: set + stay, parts }
    else if (from) from = { at: from.at + stay, parts: [...from.parts, ...parts] }
  }
  return times
}

function likelyAt(soonest: number, way: number, times: Times | undefined): Earliest['likely'] {
  if (!times?.after || times.reach <= soonest) return undefined
  const { item, until } = times.after
  return { at: times.reach, why: listed([`${item.title} until about ${timeOf(near(until))}`, ...(way > 0 ? [`${formatMinutes(way)} on the way`] : [])]) }
}

/** A time to offer, on the next five minutes: one that also fits the calendar. null when the day is over. */
export function offeredTime({ at, likely }: Earliest): string | null {
  const next = [likely?.at ?? at, at].map((minutes) => Math.ceil(minutes / 5) * 5).find((minutes) => minutes < MIDNIGHT)
  return next === undefined ? null : timeOf(next)
}

export const isTooSoon = (time: string, earliest: Earliest | undefined) => !!earliest && minuteOf(time, earliest.at) < earliest.at

export type TooSoon = { text: string; time: string | null }

/** Stops with a time you cannot make. */
export function tooSoon(items: PlanItem[], earliest: Map<string, Earliest>): Map<string, TooSoon> {
  return new Map(items.flatMap((item): [string, TooSoon][] => {
    const first = earliest.get(item.id)
    if (!item.time || !first || !isTooSoon(item.time, first)) return []
    return [[item.id, { text: `You can be here at ${timeOf(first.at)}: ${first.why}`, time: offeredTime(first) }]]
  }))
}

/** Stops whose set time falls while an earlier one is still going on, by how long that usually takes. */
export function overlaps(items: PlanItem[], legs: Leg[], date: string): Map<string, TooSoon> {
  const times = arrivals(items, legs, date)
  return new Map(items.flatMap((item): [string, TooSoon][] => {
    const { reach = 0, clash } = times.get(item.id) ?? {}
    if (!clash) return []
    const there = `${timeOf(near(clash.from))} to ${timeOf(near(clash.until))}`
    return [[item.id, { text: `Overlaps ${clash.item.title}, ${clash.isSet ? there : `about ${there}`}`, time: offeredTime({ at: reach, why: '' }) }]]
  }))
}
