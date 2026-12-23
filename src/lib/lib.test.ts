import { describe, expect, it } from 'vitest'
import { DAY_COLORS, dayColor } from './dayColors'
import { tripDays } from './dates'
import { distanceKm, gapHeight, legs } from './geo'
import { formatMoney } from './money'
import type { Coords, PlanItem } from './types'

const stop = (coords: Coords | null): PlanItem => ({
  id: 'x', type: 'sight', title: 'x', dayIndex: 0, position: 0,
  time: null, coords, notes: null, plannedCost: null,
})

describe('tripDays', () => {
  it('includes both ends, across New Year', () => {
    expect(tripDays('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02',
    ])
  })
  it('neither skips nor repeats a day when the clocks change', () => {
    expect(tripDays('2027-03-27', '2027-03-29')).toEqual(['2027-03-27', '2027-03-28', '2027-03-29'])
    expect(tripDays('2027-10-30', '2027-11-01')).toEqual(['2027-10-30', '2027-10-31', '2027-11-01'])
  })
  it('handles a one-day trip', () => {
    expect(tripDays('2027-05-12', '2027-05-12')).toEqual(['2027-05-12'])
  })
})

describe('distances', () => {
  const athens = { lat: 37.9838, lng: 23.7275 }
  const thessaloniki = { lat: 40.6401, lng: 22.9444 }

  it('matches a known distance', () => {
    expect(distanceKm(athens, thessaloniki)).toBeGreaterThan(298)
    expect(distanceKm(athens, thessaloniki)).toBeLessThan(306)
  })
  it('measures across stops that have no location', () => {
    const result = legs([stop(athens), stop(null), stop(thessaloniki)])
    expect(result.slice(0, 2)).toEqual([null, null])
    expect(result[2]).toBeCloseTo(distanceKm(athens, thessaloniki))
  })
  it('makes longer legs taller, within limits', () => {
    expect(gapHeight(null)).toBe(20)
    expect(gapHeight(0)).toBe(20)
    expect(gapHeight(1)).toBeLessThan(gapHeight(10))
    expect(gapHeight(5000)).toBe(110)
  })
})

describe('formatMoney', () => {
  it('respects how many decimals the currency has', () => {
    expect(formatMoney(1250, 'EUR')).toBe('€12.50')
    expect(formatMoney(1200, 'EUR')).toBe('€12')
    expect(formatMoney(1250, 'JPY')).toBe('¥1,250')
  })
})

describe('dayColor', () => {
  it('repeats when there are more days than colours', () => {
    expect(dayColor(DAY_COLORS.length)).toBe(dayColor(0))
  })
  it('keeps white text readable on every colour', () => {
    const luminance = (hex: string) => {
      const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    for (const c of DAY_COLORS) expect(1.05 / (luminance(c) + 0.05), c).toBeGreaterThanOrEqual(4.5)
  })
})
