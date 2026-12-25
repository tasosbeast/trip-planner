import { distanceKm } from '../../lib/geo'
import type { Call, RidePart } from '../../services/transit'
import type { WalkRoute } from '../../services/walk'
import type { Fix } from '../walk/position'
import { progressOn, type Progress } from '../walk/progress'

/** A ride ready to be followed: its line, and how far along it each stop is. */
export type Ride = {
  part: RidePart
  calls: Call[]
  /** Whether every stop is known, or only the first and the last. */
  hasStops: boolean
  route: WalkRoute
  /** Metres along the line, for each stop. */
  marks: number[]
}

/** null when it is not even known where you get on and off. */
export function rideOf(part: RidePart): Ride | null {
  const [start, end] = [part.line[0], part.line.at(-1)]
  const hasStops = (part.calls?.length ?? 0) >= 2
  const calls = hasStops ? part.calls ?? [] : start && end && part.line.length > 1
    ? [{ name: part.from, coords: { lng: start[0], lat: start[1] }, minute: 0 }, { name: part.to, coords: { lng: end[0], lat: end[1] }, minute: part.minutes }]
    : []
  if (calls.length < 2) return null
  const line = part.line.length > 1 ? part.line.map(([lng, lat]) => ({ lng, lat })) : calls.map((c) => c.coords)
  const along = [0]
  for (const [i, point] of line.slice(1).entries()) along.push((along[i] ?? 0) + distanceKm(line[i] ?? point, point) * 1000)
  const route: WalkRoute = { line, along, metres: along.at(-1) ?? 0, minutes: part.minutes, turns: [], startName: '' }
  const marks: number[] = []
  for (const call of calls) marks.push(Math.max(marks.at(-1) ?? 0, progressOn(route, call.coords, marks.at(-1)).along))
  return { part, calls, hasStops, route, marks }
}

/** Reads one row of numbers off the other, straight between two of them. */
function between(xs: number[], ys: number[], x: number): number {
  const i = xs.findIndex((v) => v > x)
  if (i < 0) return ys.at(-1) ?? 0
  const [x0, x1, y0, y1] = [xs[i - 1], xs[i], ys[i - 1], ys[i]]
  if (x0 === undefined || x1 === undefined || y0 === undefined || y1 === undefined) return ys[0] ?? 0
  return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)
}

/** Good enough to tell one stop from the next. */
const GOOD_M = 150
/** Under the ground positions stop coming. From then on the time is counted. */
const OLD_MS = 45_000
const AWAY_M = 250
/** This close to a stop, the next one is what matters. */
const AT_STOP_M = 30
const GET_OFF_M = 80

export type RideNow = {
  /** The stop ahead of you, as its place in the list. */
  next: number
  /** Until you get off, that one included. */
  left: number
  minutesLeft: number
  /** Counted by the time, since your position is not known. */
  isGuess: boolean
  /** You are somewhere this ride does not go. */
  isAway: boolean
  /** Where you get off is right here, or should be by the time. */
  isThere: boolean
  progress: Progress
}

/** Where on the ride you are, from your last position and the time since. */
export function rideNow({ calls, route, marks }: Ride, fix: Fix | null, boardedAt: number, now: number): RideNow {
  const last = calls.length - 1
  const minutes = calls.map((c) => c.minute)
  const good = fix && fix.accuracy <= GOOD_M && fix.at >= boardedAt ? fix : null
  const seen = good && progressOn(route, good.coords, between(minutes, marks, (good.at - boardedAt) / 60_000))
  const isAway = !!seen && !!good && seen.off > AWAY_M + good.accuracy
  const isKnown = !!seen && !isAway
  const isGuess = !isKnown || now - (good?.at ?? 0) > OLD_MS
  const minute = isKnown ? between(marks, minutes, seen.along) + (isGuess ? (now - (good?.at ?? now)) / 60_000 : 0) : (now - boardedAt) / 60_000
  const along = isGuess ? between(minutes, marks, minute) : (seen?.along ?? 0)
  const ahead = isGuess ? minutes.findIndex((m, i) => i > 0 && m > minute) : marks.findIndex((m, i) => i > 0 && m > along + AT_STOP_M)
  const next = ahead < 0 ? last : ahead
  const end = marks[last] ?? 0
  return {
    next, left: last - next + 1, isGuess, isAway,
    minutesLeft: Math.max(1, Math.ceil((minutes[last] ?? 0) - minute)),
    isThere: isGuess ? minute >= (minutes[last] ?? 0) : end - along < GET_OFF_M,
    progress: isKnown && !isGuess ? seen : { along, off: 0, at: pointAt(route, along) },
  }
}

function pointAt({ line, along }: WalkRoute, metres: number) {
  return {
    lat: between(along, line.map((p) => p.lat), metres),
    lng: between(along, line.map((p) => p.lng), metres),
  }
}

/** When you must have got on, if you are clearly moving along the line already. */
export function boardedBy({ route, marks, calls }: Ride, fix: Fix): number | null {
  if (fix.accuracy > 60) return null
  const { along, off } = progressOn(route, fix.coords)
  if (off > 40 || along - (marks[0] ?? 0) < 250) return null
  return fix.at - between(marks, calls.map((c) => c.minute), along) * 60_000
}

/** A ride under way, so that a phone that closed the page picks it up again. It holds no position of yours. */
export type Kept = { placeId: string; at: number; rides: RidePart[]; index: number; phase: 'walk' | 'wait' | 'aboard'; boardedAt: number; isPlanned: boolean }

const KEY = 'ride'
const TOO_OLD_MS = 4 * 3_600_000

export function readKept(placeId: string): Kept | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Kept | null
    return kept && kept.placeId === placeId && Date.now() - kept.at < TOO_OLD_MS ? kept : null
  } catch {
    return null
  }
}
export function keep(kept: Kept | null) {
  try {
    if (kept) sessionStorage.setItem(KEY, JSON.stringify(kept))
    else sessionStorage.removeItem(KEY)
  } catch {
    // Without storage it only cannot be picked up again.
  }
}
