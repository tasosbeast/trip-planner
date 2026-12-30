import { describe, expect, it } from 'vitest'
import { placeBadges, type BadgeRoom } from './badgeSpots'

/** A badge on a straight line between two points on the screen. */
const on = (from: [number, number], to: [number, number], more: Partial<BadgeRoom> = {}): BadgeRoom => ({
  width: 80, shortWidth: 30, at: (t) => ({ x: from[0] + (to[0] - from[0]) * t, y: from[1] + (to[1] - from[1]) * t }), ...more,
})

const pin = (x: number, y: number, width = 28) => ({ x, y, width, height: 28 })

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
    const stop = pin(100, 160 * free.t)
    expect(placeBadges(lines, [stop])[1]!.t).not.toBe(free.t)
  })

  it('moves off a pin in the middle of its way, and leaves out the time next to a wide group', () => {
    const [moved] = placeBadges([on([0, 0], [300, 0])], [pin(150, 0)])
    expect(moved!.short).toBe(false)
    expect(Math.abs(moved!.t - 0.5) * 300).toBeGreaterThanOrEqual(54)
    expect(placeBadges([on([0, 0], [160, 0])], [pin(0, 0), pin(160, 0, 140)])[0]!.short).toBe(true)
  })

  it('fits past the round side of a pin', () => {
    expect(placeBadges([on([0, 0], [54, 54], { width: 30 })], [pin(0, 0), pin(54, 54)])).toEqual([{ t: 0.5, short: true }])
  })

  it('hides where a pin leaves no room, unless it is the chosen way', () => {
    const line = on([0, 0], [80, 0])
    expect(placeBadges([line], [pin(40, 0, 60)])).toEqual([null])
    expect(placeBadges([{ ...line, must: true }], [pin(40, 0, 60)])).toEqual([{ t: 0.5, short: true }])
  })

  it('covers a faded pin only when there is no other way', () => {
    const line = on([0, 0], [300, 0])
    expect(placeBadges([line], [], [pin(150, 0)])[0]!.t).not.toBe(0.5)
    expect(placeBadges([line], [], [pin(150, 0, 300)])).toEqual([{ t: 0.5, short: false }])
  })

  it('shows only the icon where the time does not fit, and nothing where that does not fit either', () => {
    // Side by side there is room for a badge of 80 and one of 30 only.
    const lines = [on([0, 0], [120, 0]), on([0, 0], [160, 0]), on([0, 0], [120, 0])]
    expect(placeBadges(lines, [])).toEqual([{ t: 0.5, short: false }, { t: expect.any(Number) as number, short: true }, null])
  })
})
