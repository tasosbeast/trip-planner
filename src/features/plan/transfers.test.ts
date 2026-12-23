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
