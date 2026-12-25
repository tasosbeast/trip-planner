import { distanceKm, formatKm } from '../../lib/geo'
import type { Coords } from '../../lib/types'
import type { Turn, TurnKind, WalkRoute } from '../../services/walk'

const M_PER_DEG = 111_195
const rad = (deg: number) => (deg * Math.PI) / 180

export type Progress = {
  /** Metres of the way behind you. */
  along: number
  /** Metres between you and the way. */
  off: number
  /** Your place on the way. */
  at: Coords
}

/**
 * Where on the way you are. A way can pass the same spot twice, so a place close to
 * where you were a moment ago is preferred over one much farther on.
 */
export function progressOn({ line, along }: WalkRoute, here: Coords, before = 0): Progress {
  const stretch = Math.cos(rad(here.lat))
  let best: Progress = { along: 0, off: Infinity, at: here }
  let bestCost = Infinity
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]]
    if (!a || !b) continue
    const [ax, ay] = [(a.lng - here.lng) * stretch * M_PER_DEG, (a.lat - here.lat) * M_PER_DEG]
    const [dx, dy] = [(b.lng - a.lng) * stretch * M_PER_DEG, (b.lat - a.lat) * M_PER_DEG]
    const t = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)))
    const off = Math.hypot(ax + dx * t, ay + dy * t)
    const start = along[i - 1] ?? 0
    const metres = start + ((along[i] ?? start) - start) * t
    const cost = off + Math.min(30, Math.abs(metres - before) * 0.1)
    if (cost < bestCost) {
      bestCost = cost
      best = { along: metres, off, at: { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t } }
    }
  }
  return best
}

/** The way behind you and the way ahead, to draw them differently. */
export function splitAt({ line, along }: WalkRoute, { along: done, at }: Progress): { behind: Coords[]; ahead: Coords[] } {
  const next = along.findIndex((m) => m > done)
  if (next < 0) return { behind: line, ahead: [] }
  return { behind: [...line.slice(0, next), at], ahead: [at, ...line.slice(next)] }
}

/** The direction of the way just ahead, in degrees from north. It changes once you have turned, not before. */
export function headingOn({ line, along, turns }: WalkRoute, { along: done, at }: Progress): number | null {
  const until = Math.min(done + 20, turns.find((t) => t.at > done)?.at ?? Infinity)
  const ahead = line.find((_, i) => (along[i] ?? 0) >= until) ?? line.at(-1)
  if (!ahead || distanceKm(at, ahead) < 0.003) return null
  const angle = (Math.atan2((ahead.lng - at.lng) * Math.cos(rad(at.lat)), ahead.lat - at.lat) * 180) / Math.PI
  return (angle + 360) % 360
}

/** A turn stays on the screen until you are this far past it. */
const PAST_M = 6
/** A turn this soon after another is told with it. */
const SOON_M = 40

/** What to do next, and right after it. Nothing means straight on to the end. */
export function nextTurns({ turns }: WalkRoute, along: number): { turn: Turn; metres: number; then: Turn | null } | null {
  const index = turns.findIndex((t) => t.at > along - PAST_M)
  const turn = turns[index]
  if (!turn) return null
  const after = turns[index + 1]
  return { turn, metres: Math.max(0, turn.at - along), then: after && after.at - turn.at <= SOON_M ? after : null }
}

export const minutesLeft = ({ metres, minutes }: WalkRoute, along: number) => Math.max(1, Math.ceil((minutes * (metres - along)) / (metres || 1)))

const WORDS: Record<TurnKind, string> = {
  left: 'Turn left', right: 'Turn right', 'slight-left': 'Bear left', 'slight-right': 'Bear right',
  'sharp-left': 'Turn sharp left', 'sharp-right': 'Turn sharp right', straight: 'Keep straight on', back: 'Turn back', ferry: 'Take the ferry',
}
export const turnText = ({ kind, name }: Turn) => `${WORDS[kind]}${!name ? '' : kind === 'ferry' ? `, ${name}` : ` onto ${name}`}`

/** As exact as it can be used while walking. */
export function formatMetres(metres: number): string {
  if (metres >= 950) return formatKm(metres / 1000)
  const step = metres < 100 ? 10 : 50
  return `${Math.max(10, Math.round(metres / step) * step)} m`
}
