import { distanceKm } from '../lib/geo'
import type { Coords, TravelMode } from '../lib/types'

export type Profile = 'foot' | 'bike' | 'car'
export type Route = {
  km: number
  /** On the way only, without traffic, parking or waiting. */
  minutes: number
  /** Longitude and latitude along the roads. */
  line: [number, number][]
}

const PROFILES: Partial<Record<TravelMode, Profile>> = { walk: 'foot', bike: 'bike', car: 'car', taxi: 'car' }
/** Straight-line km beyond which nobody would travel this way. */
const FARTHEST: Record<Profile, number> = { foot: 40, bike: 150, car: 2000 }
/** A place farther than this from any road is not reached by road, such as over the sea. */
const MAX_WALK_TO_ROAD_M = 1000

const SERVICE = 'https://routing.openstreetmap.de'
/** Run by volunteers, who allow one request per second. */
const SPACING_MS = 1100
const REST_MS = 60_000

/** How to ask for this journey, or null when it does not follow roads. */
export function profileFor(mode: TravelMode | null, from: Coords, to: Coords): Profile | null {
  const profile = mode && PROFILES[mode]
  return profile && distanceKm(from, to) <= FARTHEST[profile] ? profile : null
}

/** Reads the answer defensively. null means there is no sensible route. */
export function parseRoute(json: unknown): Route | null {
  const answer = json as {
    code?: string
    waypoints?: { distance?: number }[]
    routes?: { distance?: number; duration?: number; geometry?: { coordinates?: [number, number][] } }[]
  } | null
  if (answer?.code === 'NoRoute' || answer?.code === 'NoSegment') return null
  const { distance, duration, geometry } = answer?.routes?.[0] ?? {}
  if (typeof distance !== 'number' || typeof duration !== 'number' || !geometry?.coordinates) throw new Error('Unexpected route answer')
  if (answer?.waypoints?.some((w) => (w.distance ?? 0) > MAX_WALK_TO_ROAD_M)) return null
  return { km: distance / 1000, minutes: duration / 60, line: geometry.coordinates }
}

type Job = { signal: AbortSignal; run: () => Promise<void>; drop: (reason: unknown) => void }
const waiting: Job[] = []
let busy = false
let nextAt = 0
let restUntil = 0

async function work() {
  if (busy) return
  busy = true
  for (let job = waiting.shift(); job; job = waiting.shift()) {
    const resting = () => Date.now() < restUntil
    if (!job.signal.aborted && !resting()) await new Promise((done) => setTimeout(done, Math.max(0, nextAt - Date.now())))
    if (job.signal.aborted) job.drop(job.signal.reason)
    else if (resting()) job.drop(new Error('The route service is not answering'))
    else {
      nextAt = Date.now() + SPACING_MS
      await job.run()
    }
  }
  busy = false
}

/** One at a time. What someone is waiting for goes first. */
export function fetchRoute(profile: Profile, from: Coords, to: Coords, signal: AbortSignal, urgent = false): Promise<Route | null> {
  return new Promise((resolve, reject) => {
    const run = async () => {
      try {
        const points = [from, to].map(({ lng, lat }) => `${lng},${lat}`).join(';')
        // Long drives are drawn from farther away, where every bend would only be weight.
        const overview = distanceKm(from, to) > 30 ? 'simplified' : 'full'
        const response = await fetch(`${SERVICE}/routed-${profile}/route/v1/driving/${points}?overview=${overview}&geometries=geojson`, {
          signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
        })
        // "No route" also arrives as a 400, with a reason inside.
        if (!response.ok && response.status !== 400) throw new Error(`Routes: ${response.status}`)
        resolve(parseRoute(await response.json()))
      } catch (error) {
        if (!signal.aborted) restUntil = Date.now() + REST_MS
        reject(error as Error)
      }
    }
    const job = { signal, run, drop: reject }
    if (urgent) waiting.unshift(job)
    else waiting.push(job)
    void work()
  })
}
