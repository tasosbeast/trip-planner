import { expect, it } from 'vitest'
import { area, averageOf, parseForecast, pastSpans, seasonOf } from './weather'

it('reads a forecast, and leaves out days without one', () => {
  const daily = { time: ['2027-05-12', '2027-05-13'], weather_code: [61, null], temperature_2m_min: [11.6, 12], temperature_2m_max: [18.2, 20], precipitation_probability_max: [70, 10] }
  expect(parseForecast(daily)).toEqual([{ date: '2027-05-12', code: 61, min: 11.6, max: 18.2, rain: 70 }])
  expect(parseForecast({})).toEqual([])
})

it('averages past years, and counts only days with real rain', () => {
  const year = (min: number, max: number, rain: number) => ({ temperature_2m_min: [min], temperature_2m_max: [max], precipitation_sum: [rain] })
  expect(averageOf([year(10, 20, 0.3), year(14, 24, 5)])).toEqual({ min: 12, max: 22, rain: 0.5 })
  expect(averageOf([{}])).toBeNull()
})

it('sends an area rather than an address', () => {
  expect(area({ lat: 38.7139, lng: -9.1335 })).toEqual({ lat: 38.7, lng: -9.1 })
})

it('looks at five past years that are complete, also around New Year', () => {
  const spans = pastSpans(seasonOf('2029-01-06'), '2026-12-25')
  expect(spans).toHaveLength(5)
  expect(spans[0]).toEqual({ from: '2026-01-04', to: '2026-01-18' })
  // This year's has only just passed, so its records may be missing.
  expect(pastSpans(seasonOf('2027-12-17'), '2026-12-25')[0]?.to.slice(0, 4)).toBe('2025')
  // The last days of December belong with the first of January.
  expect(seasonOf('2027-12-31')).toBe(36)
})
