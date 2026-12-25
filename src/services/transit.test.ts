import { expect, it } from 'vitest'
import { bestJourney, decodeLine, mainMode, parseJourneys, sampleTime, transitFor } from './transit'

const leg = (mode: string, minutes: number, name = '') => ({
  mode, duration: minutes * 60, routeShortName: name, from: { name: 'สยาม;Siam' }, to: { name: 'Khao San' },
  intermediateStops: [{}, {}], legGeometry: { points: '_p~iF~ps|U_ulLnnqC_mqNvxq`@', precision: 5 },
})
const trip = (minutes: number, ...legs: object[]) => ({ duration: minutes * 60, legs })
const parse = (...itineraries: object[]) => parseJourneys({ itineraries })

it('unpacks lines, longitude first', () => {
  expect(decodeLine('_p~iF~ps|U_ulLnnqC_mqNvxq`@', 5)).toEqual([[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]])
})

it('reads the walks and rides of a journey', () => {
  const [journey] = parse(trip(36, leg('WALK', 5), leg('SUBWAY', 20, 'M3'), leg('BUS', 8, '728')))
  expect(journey?.parts.map((p) => [p.mode, p.name, p.stops])).toEqual([['walk', null, 0], ['metro', 'M3', 3], ['bus', '728', 3]])
  expect(journey?.parts[1]?.from).toBe('Siam')
  expect(mainMode(journey!)).toBe('metro')
  expect(journey?.minutes).toBe(36)
})

it('lists the stops of a ride with their time, or none when one is missing', () => {
  const stop = (name: string, time: string) => ({ name, lat: 38.7, lon: -9.1, arrival: time, departure: time })
  const ride = { ...leg('BUS', 10, '728'), from: stop('A', '2026-12-28T10:07:00Z'), intermediateStops: [stop('ข;B', '2026-12-28T10:11:00Z')], to: stop('C', '2026-12-28T10:17:00Z') }
  const [journey] = parse(trip(10, ride))
  expect(journey?.parts[0]?.calls?.map((c) => [c.name, c.minute])).toEqual([['A', 0], ['B', 4], ['C', 10]])
  const [gap] = parse(trip(10, { ...ride, intermediateStops: [{ name: 'B' }] }))
  expect(gap?.parts[0]).toMatchObject({ stops: 2, calls: [] })
})

it('skips journeys with something you cannot choose, or that are only a walk', () => {
  expect(parse(trip(30, leg('AIRPLANE', 30)), trip(20, leg('WALK', 20)))).toEqual([])
  expect(() => parseJourneys({ error: 'busy' })).toThrow()
})

it('picks the journey mostly by what you chose, with few changes', () => {
  const options = parse(
    trip(30, leg('SUBWAY', 4, 'Vd'), leg('BUS', 20, '728')),
    trip(28, leg('BUS', 5, '1'), leg('BUS', 5, '2'), leg('BUS', 10, '3')),
    trip(45, leg('SUBWAY', 30, 'Az')),
  )
  expect(bestJourney(options, 'bus')?.minutes).toBe(30)
  expect(bestJourney(options, 'metro')?.parts[0]?.name).toBe('Az')
  expect(bestJourney(options.slice(0, 1), 'metro')?.minutes).toBe(30)
  expect(bestJourney(options, 'ferry')).toBeNull()
})

it('asks about a similar day soon, late in the morning there', () => {
  // 2026-12-24 is a Thursday, and Christmas is not a usual day.
  expect(sampleTime('weekday', 100, '2026-12-24')).toBe('2026-12-28T04:00:00.000Z')
  expect(sampleTime('sunday', -9, '2027-03-03')).toBe('2027-03-07T12:00:00.000Z')
})

it('only plans public transport, and not across countries', () => {
  const [a, b] = [{ lat: 38.7, lng: -9.1 }, { lat: 38.8, lng: -9.4 }]
  expect(transitFor('tram', a, b)).toBe('tram')
  expect(transitFor('car', a, b)).toBeNull()
  expect(transitFor('train', a, { lat: 41.1, lng: -8.6 })).toBeNull()
})
