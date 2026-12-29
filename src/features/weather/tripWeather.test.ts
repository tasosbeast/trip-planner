import { expect, it } from 'vitest'
import { newBooking } from '../bookings/bookingOps'
import { newItem } from '../plan/planOps'
import { dayAreas } from './tripWeather'
import { conditions, forecastText, shortText, typicalText } from './words'

const LISBON = { lat: 38.71, lng: -9.14 }
const PORTO = { lat: 41.15, lng: -8.61 }
const DATES = { startDate: '2027-05-12', endDate: '2027-05-15' }
const stop = (dayIndex: number, coords: { lat: number; lng: number }) => newItem({ title: 'Stop', dayIndex, coords })

it('follows the stops, then the bed, then stays where you were', () => {
  const stay = { ...newBooking('stay', '2027-05-13', '2027-05-14'), endDate: '2027-05-14', coords: PORTO }
  const areas = dayAreas({ ...DATES, items: [stop(0, LISBON)], bookings: [stay] }, '2027-01-01').map((d) => d.area?.lat)
  expect(areas).toEqual([38.7, 41.1, 41.1, 41.1])
  expect(dayAreas({ ...DATES, items: [], bookings: [] }, '2027-01-01').every((d) => d.area === null)).toBe(true)
})

it('keeps one area while you stay nearby, and ignores one far stop', () => {
  const near = { lat: 38.79, lng: -9.39 }
  const areas = dayAreas({ ...DATES, items: [stop(0, LISBON), stop(1, near), stop(1, near), stop(1, PORTO)], bookings: [] }, '2027-01-01')
  expect(areas[1]?.area).toEqual(areas[0]?.area)
})

it('knows which days a forecast can reach', () => {
  const reach = (today: string) => dayAreas({ ...DATES, items: [], bookings: [] }, today).map((d) => d.hasForecast)
  expect(reach('2027-04-28')).toEqual([true, true, false, false])
  expect(reach('2027-05-14')).toEqual([false, false, true, true])
})

it('sums up a trip by its coldest, warmest and wettest', () => {
  const forecast = { date: '', code: 0, min: 8, max: 15, rain: 10 }
  expect(conditions([{ forecast }, { typical: { min: 14, max: 29, rain: 0.3 } }])).toEqual({ min: 8, max: 29, rainy: true })
  expect(conditions([{ forecast }])).toMatchObject({ rainy: false })
  expect(conditions([])).toBeNull()
})

it('says it in words', () => {
  expect(forecastText({ date: '', code: 61, min: 11.6, max: 18.2, rain: 68 })).toBe('Light rain, 12 to 18°, 70% chance of rain')
  expect(forecastText({ date: '', code: 0, min: 20, max: 20.3, rain: 4 })).toBe('Clear sky, 20°')
  expect(typicalText({ min: 14.4, max: 26.3, rain: 0.31 })).toBe('Usually 14 to 26° at this time of year, rain on about 3 days in 10')
  expect(typicalText({ min: 24, max: 33, rain: 0.02 })).toContain('hardly any rain')
})

it('one line above a day says only what matters', () => {
  expect(shortText({ typical: { min: 14.4, max: 24.3, rain: 0.22 } })).toBe('Usually 14 to 24°, rain 2 days in 10')
  expect(shortText({ typical: { min: 24, max: 33, rain: 0.02 } })).toBe('Usually 24 to 33°, hardly any rain')
  expect(shortText({ forecast: { date: '2027-05-12', code: 61, min: 12.4, max: 23.6, rain: 70 } })).toBe('Light rain, 12 to 24°, 70% rain')
  expect(shortText({})).toBeNull()
})
