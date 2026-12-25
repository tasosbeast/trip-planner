import { distanceKm } from '../lib/geo'
import type { Coords } from '../lib/types'
import { askRoutes, MAX_WALK_TO_ROAD_M, SERVICE } from './routes'

export type TurnKind = 'left' | 'slight-left' | 'sharp-left' | 'right' | 'slight-right' | 'sharp-right' | 'straight' | 'back' | 'ferry'
export type Turn = {
  /** Metres from the start of the way. */
  at: number
  kind: TurnKind
  /** The street it leads into. Empty when it has no name. */
  name: string
}
export type WalkRoute = {
  metres: number
  minutes: number
  line: Coords[]
  /** For each point of the line, the metres from its start. */
  along: number[]
  turns: Turn[]
  /** The street you set off on. */
  startName: string
}

/** Turns closer together than this are one, since a phone cannot tell them apart. */
const SAME_TURN_M = 18

/** From -180 (left) to 180 (right). */
const bend = (before: number, after: number) => ((after - before + 540) % 360) - 180

function kindOf(degrees: number): TurnKind {
  const size = Math.abs(degrees)
  if (size < 25) return 'straight'
  if (size > 165) return 'back'
  const side = degrees < 0 ? 'left' : 'right'
  return size < 55 ? `slight-${side}` : size > 125 ? `sharp-${side}` : side
}

type Step = {
  name?: string
  mode?: string
  maneuver?: { type?: string; bearing_before?: number; bearing_after?: number }
  geometry?: { coordinates?: [number, number][] }
}

/** Reads the answer defensively. null means there is no way on foot. */
export function parseWalk(json: unknown): WalkRoute | null {
  const answer = json as {
    code?: string
    waypoints?: { distance?: number }[]
    routes?: { duration?: number; legs?: { steps?: Step[] }[] }[]
  } | null
  if (answer?.code === 'NoRoute' || answer?.code === 'NoSegment') return null
  const route = answer?.routes?.[0]
  const steps = route?.legs?.flatMap((leg) => leg.steps ?? []) ?? []
  if (typeof route?.duration !== 'number' || steps.length === 0) throw new Error('Unexpected walk answer')
  if (answer?.waypoints?.some((w) => (w.distance ?? 0) > MAX_WALK_TO_ROAD_M)) return null

  const line: Coords[] = []
  const along: number[] = []
  const raw: { at: number; before: number; after: number; name: string; type: string; isFerry: boolean }[] = []
  for (const { name = '', mode, maneuver, geometry } of steps) {
    raw.push({
      at: along.at(-1) ?? 0, before: maneuver?.bearing_before ?? 0, after: maneuver?.bearing_after ?? 0,
      name, type: maneuver?.type ?? '', isFerry: mode === 'ferry',
    })
    for (const [lng, lat] of geometry?.coordinates ?? []) {
      const last = line.at(-1)
      if (last?.lng === lng && last.lat === lat) continue
      along.push((along.at(-1) ?? 0) + (last ? distanceKm(last, { lat, lng }) * 1000 : 0))
      line.push({ lat, lng })
    }
  }
  const metres = along.at(-1) ?? 0
  if (line.length < 2) throw new Error('Unexpected walk answer')

  const turns: Turn[] = []
  const changes = raw.filter((s) => s.type !== 'depart' && s.type !== 'arrive')
  for (let i = 0; i < changes.length;) {
    const first = changes[i]
    if (!first) break
    let last = first
    // A ferry is worth its own line, however short the pier.
    for (i++; !first.isFerry; i++) {
      const following = changes[i]
      if (!following || following.isFerry || following.at - last.at > SAME_TURN_M) break
      last = following
    }
    const kind = first.isFerry ? 'ferry' : kindOf(bend(first.before, last.after))
    // Going straight on needs no telling, except where the way splits.
    if (kind === 'straight' && first.type !== 'fork') continue
    turns.push({ at: first.at, kind, name: last.name })
  }
  return { metres, minutes: route.duration / 60, line, along, turns, startName: raw[0]?.name ?? '' }
}

const point = ({ lng, lat }: Coords) => `${lng.toFixed(5)},${lat.toFixed(5)}`

/** Not kept anywhere: it starts where you are. */
export const fetchWalk = (from: Coords, to: Coords, signal: AbortSignal): Promise<WalkRoute | null> =>
  askRoutes(async (limit) => {
    const response = await fetch(`${SERVICE}/routed-foot/route/v1/driving/${point(from)};${point(to)}?overview=false&geometries=geojson&steps=true`, { signal: limit })
    if (!response.ok && response.status !== 400) throw new Error(`Walk: ${response.status}`)
    return parseWalk(await response.json())
  }, signal, true)
