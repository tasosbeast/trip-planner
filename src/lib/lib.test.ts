import { describe, expect, it } from 'vitest'
import { DAY_COLORS, dayColor } from './dayColors'
import { tripDays, tripStatus } from './dates'
import { distanceKm, flightArc, gapHeight, legs, pointAlong } from './geo'
import { formatMoney, parseMoney } from './money'
import type { Coords, PlanItem } from './types'

const stop = (coords: Coords | null): PlanItem => ({
  id: 'x', type: 'sight', title: 'x', dayIndex: 0, position: 0,
  time: null, travelMode: null, coords, address: null, visitMinutes: null, hours: null, link: null, bookingRef: null, notes: null, plannedCost: null,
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
    expect(gapHeight(null)).toBe(48)
    expect(gapHeight(0)).toBe(48)
    expect(gapHeight(1)).toBeLessThan(gapHeight(10))
    expect(gapHeight(5000)).toBe(138)
  })
  it('finds a point part-way along a route', () => {
    const route = [{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 0, lng: 4 }]
    expect(pointAlong(route, 0)).toEqual(route[0])
    expect(pointAlong(route, 0.5)?.lng).toBeCloseTo(2)
    expect(pointAlong(route, 1)).toEqual(route[2])
    expect(pointAlong([], 0.5)).toBeNull()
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
  it('stays readable on the dark panel, and behind dark pin numbers', () => {
    const luminance = (hex: string) => {
      const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    for (const c of DAY_COLORS) {
      expect((luminance(c) + 0.05) / (luminance('#0D1533') + 0.05), c).toBeGreaterThanOrEqual(6)
    }
  })
})

describe('tripStatus', () => {
  const status = (today: string) => tripStatus('2027-05-12', '2027-05-15', today)
  it('counts down, then counts days, then ends', () => {
    expect(status('2027-05-02')).toBe('In 10 days')
    expect(status('2027-05-11')).toBe('Tomorrow')
    expect(status('2027-05-12')).toBe('Day 1 of 4')
    expect(status('2027-05-15')).toBe('Day 4 of 4')
    expect(status('2027-05-16')).toBe('Finished')
  })
})

describe('parseMoney', () => {
  it('accepts a point or a comma for decimals', () => {
    expect(parseMoney('1200', 'EUR')).toBe(120000)
    expect(parseMoney(' 1200,5 ', 'EUR')).toBe(120050)
    expect(parseMoney('19.99', 'EUR')).toBe(1999)
    expect(parseMoney('1200', 'JPY')).toBe(1200)
  })
  it('refuses anything ambiguous or invalid', () => {
    for (const text of ['1.200', '1,200.50', '-5', 'abc', '', '99999999999999999']) {
      expect(parseMoney(text, 'EUR'), text).toBeNull()
    }
    expect(parseMoney('12.5', 'JPY')).toBeNull()
  })
})

it('curves a long flight the way it is flown', () => {
  const athens = { lat: 37.94, lng: 23.95 }
  const bangkok = { lat: 13.69, lng: 100.75 }
  const arc = flightArc(athens, bangkok)
  expect(arc[0]?.lng).toBeCloseTo(athens.lng)
  expect(arc.at(-1)?.lat).toBeCloseTo(bangkok.lat)
  // Halfway, the great circle runs north of the straight line on the map.
  expect(arc[Math.floor(arc.length / 2)]!.lat).toBeGreaterThan((athens.lat + bangkok.lat) / 2 + 3)
})

it('crosses the date line without a jump around the world', () => {
  const arc = flightArc({ lat: 35.55, lng: 139.78 }, { lat: 21.32, lng: -157.92 })
  arc.slice(1).forEach((p, i) => expect(Math.abs(p.lng - arc[i]!.lng)).toBeLessThan(20))
  expect(arc.at(-1)?.lng).toBeCloseTo(202.08)
})

it('draws nothing odd between identical places', () => {
  const here = { lat: 1, lng: 2 }
  flightArc(here, here).forEach((p) => expect([p.lat, p.lng]).toEqual([1, 2]))
})
