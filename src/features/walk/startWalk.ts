import { distanceKm } from '../../lib/geo'
import type { Coords } from '../../lib/types'
import { profileFor } from '../../services/routes'
import { fetchWalk, type WalkRoute } from '../../services/walk'
import { watchPosition, type Fix } from './position'
import { progressOn, type Progress } from './progress'

export type Walk = {
  /**
   * blocked: the browser may not tell the position. lost: it cannot. weak: it knows only the area.
   * far: too far to walk. none: there is no way on foot. failed: the way did not load.
   */
  status: 'locating' | 'blocked' | 'lost' | 'weak' | 'far' | 'asking' | 'none' | 'failed' | 'walking' | 'arrived'
  fix: Fix | null
  route: WalkRoute | null
  progress: Progress | null
  /** You left the way: a new one is being looked up, or could not be. */
  detour: 'asking' | 'failed' | null
}

export const NOT_STARTED: Walk = { status: 'locating', fix: null, route: null, progress: null, detour: null }

/** A position less exact than this says nothing about streets. */
const WEAK_M = 200
/** You are off the way at this distance, plus what the position may be wrong by. */
const OFF_M = 30
/** One stray position is no detour. */
const OFF_FOR_MS = 8_000
/** The least time between two questions to the route service. */
const ASK_AGAIN_MS = 20_000
const THERE_M = 25
const END_M = 15
/** With a position less exact than this, being there would be a guess. */
const SURE_M = 60

/** Follows where you are until you get there or it is stopped. Your position goes only to the route service. */
export function startWalk(to: Coords, show: (walk: Walk) => void): () => void {
  const gone = new AbortController()
  const { signal } = gone
  let walk = NOT_STARTED
  let offSince: number | null = null
  let isAsking = false
  let askedAt = -Infinity

  const change = (part: Partial<Walk>) => {
    if (signal.aborted) return
    walk = { ...walk, ...part }
    show(walk)
  }

  function locate(fix: Fix) {
    const { route, progress: before } = walk
    const isSure = fix.accuracy <= SURE_M
    const progress = route && progressOn(route, fix.coords, before?.along)
    if (progress && progress.off > OFF_M + fix.accuracy) offSince ??= Date.now()
    else offSince = null
    const atEnd = !!route && !!progress && route.metres - progress.along < END_M && progress.off < OFF_M
    if (isSure && (atEnd || distanceKm(fix.coords, to) * 1000 < THERE_M)) {
      change({ status: 'arrived', fix, progress, detour: null })
      gone.abort()
      return
    }
    change({ fix, progress, ...(route && offSince === null ? { detour: null } : {}) })
    if (!route && walk.status !== 'none') {
      if (!profileFor('walk', fix.coords, to)) change({ status: 'far' })
      else void ask(fix.coords)
    } else if (offSince !== null && Date.now() - offSince >= OFF_FOR_MS) void ask(fix.coords)
  }

  async function ask(from: Coords) {
    if (isAsking || Date.now() - askedAt < ASK_AGAIN_MS) return
    isAsking = true
    askedAt = Date.now()
    change(walk.route ? { detour: 'asking' } : { status: walk.status === 'failed' ? 'failed' : 'asking' })
    try {
      const route = await fetchWalk(from, to, signal)
      if (signal.aborted) return
      if (route) {
        offSince = null
        change({ status: 'walking', route, progress: progressOn(route, walk.fix?.coords ?? from), detour: null })
      } else change(walk.route ? { detour: 'failed' } : { status: 'none' })
    } catch {
      change(walk.route ? { detour: 'failed' } : { status: 'failed' })
    } finally {
      isAsking = false
    }
  }

  const isPossible = watchPosition(
    signal,
    (fix) => {
      if (fix.accuracy <= WEAK_M) locate(fix)
      else if (!walk.route) change({ status: profileFor('walk', fix.coords, to) ? 'weak' : 'far', fix })
    },
    (problem) => {
      // On the way, the last position is better than none.
      if (problem === 'blocked' || !walk.route) change({ status: problem })
    },
  )
  if (!isPossible) {
    show({ ...NOT_STARTED, status: 'blocked' })
    return () => {}
  }
  // Back online: no need to wait before asking again.
  window.addEventListener('online', () => { askedAt = -Infinity; if (walk.fix && walk.fix.accuracy <= WEAK_M) locate(walk.fix) }, { signal })
  return () => gone.abort()
}
