import { expect, it } from 'vitest'
import type { Booking, Coords } from '../../lib/types'
import { newBooking } from '../bookings/bookingOps'
import { newItem } from './planOps'
import { terminals } from './transfers'
import { tripLegs } from './useLegs'

const ATH = { lat: 37.94, lng: 23.94 }
const DOH = { lat: 25.27, lng: 51.61 }
const BKK = { lat: 13.69, lng: 100.75 }
const HKT = { lat: 8.11, lng: 98.31 }
const palace = { lat: 13.75, lng: 100.49 }
const phuketTown = { lat: 7.88, lng: 98.39 }

const D1 = '2027-02-22'
const D2 = '2027-02-23'
const stop = (coords: Coords | null, time: string | null = null, dayIndex = 0) => newItem({ title: 'Stop', type: 'sight', coords, dayIndex, time })
const flight = (title: string, fromCoords: Coords, toCoords: Coords, startDate: string, startTime: string, endDate: string, endTime: string): Booking =>
  ({ ...newBooking('flight', D1, D2), id: title, title, from: `from ${title}`, to: `to ${title}`, fromCoords, toCoords, startDate, startTime, endDate, endTime })
const names = (...args: Parameters<typeof terminals>) => {
  const { arrival, departure } = terminals(...args)
  return [arrival?.name ?? null, departure?.name ?? null]
}

it('starts where you land, not where you changed planes', () => {
  const there = [flight('one', ATH, DOH, D1, '01:00', D1, '06:00'), flight('two', DOH, BKK, D1, '08:00', D1, '18:00')]
  expect(names([stop(palace), stop(palace)], there, D1)).toEqual(['to two', null])
  expect(names([stop(palace)], there, D2)).toEqual([null, null])
})

it('ends where you leave from', () => {
  expect(names([stop(palace)], [flight('home', BKK, ATH, D2, '23:00', D2, '23:59')], D2)).toEqual([null, 'from home'])
})

it('a flight inside the trip belongs to the side its stops are on', () => {
  const inside = [flight('hop', BKK, HKT, D1, '12:00', D1, '13:30')]
  expect(names([stop(palace)], inside, D1)).toEqual([null, 'from hop'])
  expect(names([stop(phuketTown)], inside, D1)).toEqual(['to hop', null])
  expect(names([stop(palace), stop(phuketTown)], inside, D1)).toEqual([null, null])
})

it('leaves out stops at another time, at the airport itself or without a place', () => {
  const there = [flight('late', ATH, BKK, D1, '10:00', D1, '22:00')]
  expect(names([stop(palace, '15:00')], there, D1)).toEqual([null, null])
  expect(names([stop(BKK), stop(palace)], there, D1)).toEqual([null, null])
  expect(names([stop(null)], there, D1)).toEqual([null, null])
})

it('joins them to the day in order, and does not take over a walk meant for another stop', () => {
  const items = [{ ...stop(palace), travelMode: 'walk' as const }, { ...stop({ lat: 13.746, lng: 100.493 }), position: 1, travelMode: 'walk' as const }]
  const legs = tripLegs(items, [flight('in', ATH, BKK, D1, '01:00', D1, '09:00'), { ...flight('out', BKK, ATH, D1, '20:00', D2, '02:00'), transferMode: 'taxi' }], D1)
  expect(legs.map(({ fromName, toName, mode }) => [fromName, toName, mode])).toEqual([
    ['to in', 'Stop', null], ['Stop', 'Stop', 'walk'], ['Stop', 'from out', 'taxi'],
  ])
})

const KARATU = { lat: -3.34, lng: 35.67 }
const TARANGIRE = { lat: -3.83, lng: 36.0 }
const ARUSHA = { lat: -3.37, lng: 36.69 }
const stay = (title: string, coords: Coords | null, startDate: string, endDate: string, startTime: string | null = null): Booking =>
  ({ ...newBooking('stay', D1, D2), id: title, title, coords, startDate, endDate, startTime })

it('goes from the stay you leave, by the stops, to the stay you get to', () => {
  const stays = [stay('new', ARUSHA, D2, '2027-02-24', '20:00'), stay('old', KARATU, D1, D2)]
  expect(names([stop(TARANGIRE, '08:45')], stays, D2)).toEqual(['old', 'new'])
  const legs = tripLegs([stop(TARANGIRE, '08:45', 1)], stays, D1)
  expect(legs.map(({ fromName, toName }) => [fromName, toName])).toEqual([['old', 'Stop'], ['Stop', 'new']])
})

it('leaves days in one stay alone, and stays without a place or right at the stop', () => {
  expect(names([stop(TARANGIRE)], [stay('long', KARATU, D1, '2027-02-24')], D2)).toEqual([null, null])
  expect(names([stop(TARANGIRE)], [stay('nowhere', null, D1, D2)], D2)).toEqual([null, null])
  expect(names([stop(KARATU)], [stay('here', KARATU, D1, D2)], D2)).toEqual([null, null])
})

it('prefers the airport, and does not draw a line to a stay you fly to', () => {
  const out = flight('hop', BKK, HKT, D2, '12:00', D2, '13:30')
  const stays = [stay('bangkok', palace, D1, D2), stay('phuket', phuketTown, D2, '2027-02-24')]
  expect(names([stop({ lat: 13.746, lng: 100.53 }, null, 1)], [out, ...stays], D2)).toEqual(['bangkok', 'from hop'])
  expect(names([stop({ lat: 7.9, lng: 98.3 }, null, 1)], [out, ...stays], D2)).toEqual(['to hop', 'phuket'])
  expect(names([stop({ lat: 13.746, lng: 100.53 }, null, 1)], [{ ...out, fromCoords: null }, ...stays], D2)).toEqual(['bangkok', null])
})
