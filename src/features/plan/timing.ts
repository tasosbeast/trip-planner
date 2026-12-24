import { distanceKm } from '../../lib/geo'
import { timeOf } from '../../lib/hours'
import { formatMinutes, travelMinutes } from '../../lib/travelTime'
import type { PlanItem } from '../../lib/types'
import { clock } from './meals'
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

export type Earliest = {
  /** Minutes after midnight of the day it starts on, so it can pass 1440. */
  at: number
  /** What it is made of, like "60 min at the museum and 4 min on the way". */
  why: string
}

const listed = (parts: string[]) => [parts.slice(0, -1).join(', '), ...parts.slice(-1)].filter(Boolean).join(' and ')

/** The time of a stop. A bar at 01:00 after a dinner is still the same evening. */
export const minuteOf = (time: string, after: number) => {
  const at = clock(time)
  return at < EARLY && after >= LATE ? at + MIDNIGHT : at
}

/**
 * The soonest you can be at each stop of a day: when you get to the ones before it, how long you
 * said you stay there, and the way. A stay you did not fill in is not guessed, so it counts as nothing.
 */
export function earliestTimes(items: PlanItem[], legs: Leg[]): Map<string, Earliest> {
  const times = new Map<string, Earliest>()
  let from: { at: number; parts: string[] } | null = null
  for (const item of items) {
    const leg = legs.find((l) => l.id === item.id && !l.arrival)
    if (from) {
      const way = leg ? Math.round(minutesOnTheWay(leg)) : 0
      from = { at: from.at + way, parts: way > 0 ? [...from.parts, `${formatMinutes(way)} on the way`] : from.parts }
      if (from.parts.length > 0) times.set(item.id, { at: from.at, why: listed(from.parts) })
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

/** A time to offer, on the next five minutes. null when the day is over. */
export function offeredTime({ at }: Earliest): string | null {
  const rounded = Math.ceil(at / 5) * 5
  return rounded < MIDNIGHT ? timeOf(rounded) : null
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
