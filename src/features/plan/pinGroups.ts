import type { Coords } from '../../lib/types'

/** Pins closer than this on screen, in pixels, cover each other. */
export const REACH = 30
/** How far apart they should be after zooming in. */
const APART = 72
/** Closer than this the map shows nothing more. */
export const CLOSEST_ZOOM = 18

export type Spot = { id: string; x: number; y: number }
type Group<T> = { x: number; y: number; members: T[] }

/** Puts pins that cover each other together. Those with room around them stay alone. */
export function pinGroups<T extends Spot>(spots: T[]): T[][] {
  let groups: Group<T>[] = spots.map((s) => ({ x: s.x, y: s.y, members: [s] }))
  // The middle of a group moves as it grows, so it may come to cover another one.
  for (;;) {
    const next: Group<T>[] = []
    for (const group of groups) {
      const near = next.find((g) => Math.hypot(g.x - group.x, g.y - group.y) < REACH)
      if (!near) {
        next.push({ ...group })
        continue
      }
      const [a, b] = [near.members.length, group.members.length]
      near.x = (near.x * a + group.x * b) / (a + b)
      near.y = (near.y * a + group.y * b) / (a + b)
      near.members = [...near.members, ...group.members]
    }
    if (next.length === groups.length) return next.map((g) => g.members)
    groups = next
  }
}

/** Numbers of stops as one would say them, like 2–3 or 1, 3–5. */
export function numberRuns(numbers: number[]): string {
  const runs: [number, number][] = []
  for (const n of [...numbers].sort((a, b) => a - b)) {
    const last = runs.at(-1)
    if (last && n === last[1] + 1) last[1] = n
    else runs.push([n, n])
  }
  return runs.map(([from, to]) => (from === to ? from : `${from}–${to}`)).join(', ')
}

/** Where a place is on a flat map of the world as wide as 1. */
const flat = ({ lat, lng }: Coords) => ({ x: lng / 360, y: Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI) })

/** The zoom at which these come apart, or null when they are in the same place. */
export function zoomApart(places: Coords[]): number | null {
  const points = places.map(flat)
  const zooms = points.flatMap((a, i) => points.slice(i + 1).map((b) => Math.log2(APART / (512 * Math.hypot(a.x - b.x, a.y - b.y)))))
  // Some may share a place while others do not, and those still come apart.
  const possible = zooms.filter((z) => z <= CLOSEST_ZOOM)
  return possible.length > 0 ? Math.max(...possible) : null
}
