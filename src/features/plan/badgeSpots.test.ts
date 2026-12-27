import { describe, expect, it } from 'vitest'
import { placeBadges, type BadgeRoom } from './badgeSpots'

/** A badge on a straight line between two points on the screen. */
const on = (from: [number, number], to: [number, number], more: Partial<BadgeRoom> = {}): BadgeRoom => ({
  width: 80, shortWidth: 30, at: (t) => ({ x: from[0] + (to[0] - from[0]) * t, y: from[1] + (to[1] - from[1]) * t }), ...more,
})

describe('placeBadges', () => {
  it('leaves badges with room around them in the middle', () => {
    expect(placeBadges([on([0, 0], [300, 0]), on([0, 200], [300, 200])], [])).toEqual([{ t: 0.5, short: false }, { t: 0.5, short: false }])
  })

  it('moves the second of two on almost the same way along its own line', () => {
    const [first, second] = placeBadges([on([100, 0], [90, 160]), on([100, 0], [70, 160])], [])
    expect(first).toEqual({ t: 0.5, short: false })
    expect(second?.short).toBe(false)
    expect(Math.abs((second!.t - 0.5) * 160)).toBeGreaterThanOrEqual(30)
  })

  it('does not move a badge onto a stop', () => {
    const lines = [on([100, 0], [100, 160]), on([100, 0], [100, 160])]
    const free = placeBadges(lines, [])[1]!
    const stop = { x: 100, y: 160 * free.t }
    expect(placeBadges(lines, [stop])[1]!.t).not.toBe(free.t)
  })

  it('shows only the icon where the time does not fit, and nothing where that does not fit either', () => {
    // Side by side there is room for a badge of 80 and one of 30 only.
    const lines = [on([0, 0], [120, 0]), on([0, 0], [160, 0]), on([0, 0], [120, 0])]
    expect(placeBadges(lines, [])).toEqual([{ t: 0.5, short: false }, { t: expect.any(Number) as number, short: true }, null])
  })
})
