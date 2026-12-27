export type Point = { x: number; y: number }
/** A badge with a travel time, as it needs room on screen, in pixels. */
export type BadgeRoom = {
  width: number
  /** Without the time. */
  shortWidth: number
  /** Where it stands when it is this far along its way, from 0 to 1. */
  at: (t: number) => Point
}
export type BadgeSpot = { t: number; short: boolean }

export const HEIGHT = 30
const GAP = 5
export const PIN = 28
/** From the middle outwards, but not up to the stops at the ends. */
const STEPS = [0.5, ...[0.05, 0.1, 0.15, 0.2, 0.25, 0.3].flatMap((d) => [0.5 - d, 0.5 + d])]

export type Box = Point & { width: number; height: number }
export const touch = (a: Box, b: Box, gap: number) =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 + gap && Math.abs(a.y - b.y) < (a.height + b.height) / 2 + gap

/**
 * Keeps badges from covering each other. The first ones choose first. The others move along their own way, then leave
 * out the time, and are null where even the icon has no room.
 */
export function placeBadges(badges: BadgeRoom[], pins: Point[]): (BadgeSpot | null)[] {
  const taken: Box[] = []
  const stops = pins.map((p) => ({ ...p, width: PIN, height: PIN }))
  return badges.map(({ width, shortWidth, at }) => {
    const points = STEPS.map((t) => ({ t, ...at(t) }))
    for (const own of width > shortWidth ? [width, shortWidth] : [shortWidth]) {
      for (const { t, x, y } of points) {
        const box = { x, y, width: own, height: HEIGHT }
        if (taken.some((other) => touch(box, other, GAP))) continue
        // One in the middle may come near another stop, but none is moved onto one.
        if (t !== 0.5 && stops.some((stop) => touch(box, stop, 0))) continue
        taken.push(box)
        return { t, short: own === shortWidth }
      }
    }
    return null
  })
}
