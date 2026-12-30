export type Point = { x: number; y: number }
/** A badge with a travel time, as it needs room on screen, in pixels. */
export type BadgeRoom = {
  width: number
  /** Without the time. */
  shortWidth: number
  /** Where it stands when it is this far along its way, from 0 to 1. */
  at: (t: number) => Point
  /** Of the chosen way: shown even where there is no room. */
  must?: boolean
}
export type BadgeSpot = { t: number; short: boolean }

export const HEIGHT = 30
const GAP = 5
export const PIN = 28
/** From the middle outwards, but not up to the stops at the ends. */
const STEPS = [0.5, ...[0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.34, 0.38].flatMap((d) => [0.5 - d, 0.5 + d])]

export type Box = Point & { width: number; height: number }
export const touch = (a: Box, b: Box, gap: number) =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 + gap && Math.abs(a.y - b.y) < (a.height + b.height) / 2 + gap

/** Whether a badge covers a pin, which is round when it is as wide as it is high. */
const covers = (badge: Box, pin: Box) => {
  if (pin.width !== pin.height) return touch(badge, pin, 0)
  const [x, y] = [Math.max(0, Math.abs(badge.x - pin.x) - badge.width / 2), Math.max(0, Math.abs(badge.y - pin.y) - badge.height / 2)]
  return Math.hypot(x, y) < pin.width / 2
}

/**
 * Keeps badges off each other and off the pins. The first ones choose first. The others move along their own way, then
 * leave out the time, and are null where even the icon has no room. Faded pins are only covered when there is no other way.
 */
export function placeBadges(badges: BadgeRoom[], pins: Box[], faded: Box[] = []): (BadgeSpot | null)[] {
  const taken: Box[] = []
  return badges.map(({ width, shortWidth, at, must }) => {
    const points = STEPS.map((t) => ({ t, ...at(t) }))
    for (const own of width > shortWidth ? [width, shortWidth] : [shortWidth]) {
      const free = points.map(({ t, x, y }) => ({ t, box: { x, y, width: own, height: HEIGHT } }))
        .filter(({ box }) => !taken.some((other) => touch(box, other, GAP)) && !pins.some((pin) => covers(box, pin)))
      const found = free.find(({ box }) => !faded.some((pin) => covers(box, pin))) ?? free[0]
      if (!found) continue
      taken.push(found.box)
      return { t: found.t, short: own === shortWidth }
    }
    if (!must) return null
    taken.push({ ...at(0.5), width: shortWidth, height: HEIGHT })
    return { t: 0.5, short: true }
  })
}
