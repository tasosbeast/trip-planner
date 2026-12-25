import { useCallback, useEffect, useState } from 'react'
import { distanceKm } from '../../lib/geo'
import type { Coords } from '../../lib/types'
import type { Route } from '../../services/routes'
import { fetchJourneyNow, transitFor, type RidePart, type TransitMode } from '../../services/transit'
import { watchPosition, type Fix } from '../walk/position'
import { boardedBy, keep, readKept, rideOf, type Kept, type Ride } from './ride'

/** Stops closer than this need no directions between them. */
const NO_WALK_M = 80
/** With a position less exact than this, the nearest stop would be a guess. */
const WEAK_M = 200
/** Then the journey from the plan will do. */
const PATIENCE_MS = 12_000

export type Stage = { phase: 'walk' | 'wait' | 'aboard'; ride: Ride; index: number; count: number; next: Ride | null; boardedAt: number } | { phase: 'end' }
export type Problem = 'blocked' | 'lost' | 'far' | 'none' | 'failed'

const ridesOf = (route: Route | null | undefined) => (route?.parts ?? []).filter((p) => p.mode !== 'walk')
const isUsable = (rides: RidePart[]) => rides.length > 0 && rides.every((r) => rideOf(r))

/** Finds a journey from where you are, and keeps track of which part of it you are in. */
export function useRide(placeId: string, to: Coords, mode: TransitMode | null, planned: Route | null) {
  const [kept, setKept] = useState<Kept | null>(() => {
    const before = readKept(placeId)
    return before && isUsable(before.rides) ? before : null
  })
  const [problem, setProblem] = useState<Problem | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [fix, setFix] = useState<Fix | null>(null)
  const plan = ridesOf(planned)
  const hasPlan = isUsable(plan)
  const isFinding = !kept && !problem

  const change = useCallback((next: Kept | null) => { keep(next); setKept(next) }, [])
  const begin = useCallback((rides: RidePart[], isPlanned: boolean) => {
    change({ placeId, at: Date.now(), rides, index: 0, phase: 'walk', boardedAt: 0, isPlanned })
  }, [change, placeId])

  useEffect(() => {
    if (!isFinding) return
    const gone = new AbortController()
    const { signal } = gone
    let isAsking = false
    const stop = (why: Problem) => { if (!signal.aborted) setProblem(why) }
    async function ask(from: Coords) {
      if (isAsking) return
      const kind = transitFor(mode, from, to)
      if (!kind) return stop('far')
      isAsking = true
      try {
        const journey = await fetchJourneyNow(kind, from, to, signal)
        if (signal.aborted) return
        const rides = ridesOf(journey)
        if (isUsable(rides)) begin(rides, false)
        else stop('none')
      } catch {
        stop('failed')
      }
    }
    if (!watchPosition(signal, (f) => { if (f.accuracy <= WEAK_M) void ask(f.coords) }, (why) => { if (!isAsking) stop(why) })) setTimeout(() => stop('blocked'))
    const timer = setTimeout(() => { if (!isAsking) stop('lost') }, PATIENCE_MS)
    return () => {
      clearTimeout(timer)
      gone.abort()
    }
  }, [isFinding, attempt, mode, to, begin])

  const phase = kept?.phase
  // On foot, the walk looks for itself.
  const isRiding = phase === 'wait' || phase === 'aboard'
  useEffect(() => {
    if (!isRiding) return
    const gone = new AbortController()
    watchPosition(gone.signal, setFix, () => {})
    return () => gone.abort()
  }, [isRiding])

  const stage: Stage | null = kept && stageOf(kept)

  // You may have forgotten to say that you got on.
  const boarded = kept && phase === 'wait' && stage?.phase === 'wait' && fix && fix.at > kept.at ? boardedBy(stage.ride, fix) : null
  useEffect(() => {
    if (kept && boarded !== null) change({ ...kept, phase: 'aboard', boardedAt: boarded })
  }, [kept, boarded, change])

  return {
    stage, problem, fix, hasPlan, isPlanned: kept?.isPlanned ?? false,
    usePlan: () => begin(plan, true),
    atStop: useCallback(() => { if (kept) change({ ...kept, at: Date.now(), phase: 'wait' }) }, [kept, change]),
    getOn: () => { if (kept) change({ ...kept, phase: 'aboard', boardedAt: Date.now() }) },
    getOff: () => {
      if (!kept) return
      const index = kept.index + 1
      const [here, there] = [kept.rides[kept.index], kept.rides[index]].map((r) => r && rideOf(r))
      const [from, next] = [here?.calls.at(-1), there?.calls[0]]
      const isSame = !!from && !!next && distanceKm(from.coords, next.coords) * 1000 < NO_WALK_M
      change({ ...kept, at: Date.now(), index, phase: isSame ? 'wait' : 'walk', boardedAt: 0 })
    },
    /** Forgets this journey and looks up another. */
    again: () => { change(null); setProblem(null); setFix(null); setAttempt((n) => n + 1) },
    end: useCallback(() => keep(null), []),
  }
}

function stageOf({ rides, index, phase, boardedAt }: Kept): Stage | null {
  const part = rides[index]
  if (!part) return { phase: 'end' }
  const ride = rideOf(part)
  const after = rides[index + 1]
  return ride && { phase, ride, index, count: rides.length, next: after ? rideOf(after) : null, boardedAt }
}
