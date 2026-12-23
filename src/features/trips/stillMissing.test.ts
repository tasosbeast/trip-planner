import { expect, it } from 'vitest'
import { newBooking } from '../bookings/bookingOps'
import { newItem } from '../plan/planOps'
import { stillMissing } from './stillMissing'

const trip = { startDate: '2027-05-12', endDate: '2027-05-15' }
const stop = (dayIndex: number | null, type: 'sight' | 'stay' = 'sight') => newItem({ title: 'x', type, coords: null, dayIndex })
const booking = (kind: 'stay' | 'flight' | 'car', startDate: string, endDate: string) => ({ ...newBooking(kind, startDate, endDate), startDate, endDate })

it('counts days without a plan and nights without a bed', () => {
  expect(stillMissing(trip, [], [], '2027-01-01')).toEqual({ days: 4, nights: 3 })
  expect(stillMissing(trip, [stop(0), stop(0), stop(null)], [booking('stay', '2027-05-12', '2027-05-14')], '2027-01-01')).toEqual({ days: 3, nights: 1 })
})

it('needs no bed on a night flight, but does with a hired car', () => {
  expect(stillMissing(trip, [], [booking('flight', '2027-05-12', '2027-05-13')], '2027-01-01')).toEqual({ days: 2, nights: 2 })
  expect(stillMissing(trip, [], [booking('car', '2027-05-12', '2027-05-15')], '2027-01-01')).toEqual({ days: 2, nights: 3 })
  expect(stillMissing(trip, [stop(1, 'stay')], [], '2027-01-01')).toEqual({ days: 3, nights: 2 })
})

it('looks only ahead during the trip, and a day trip needs no bed', () => {
  expect(stillMissing(trip, [], [], '2027-05-14')).toEqual({ days: 2, nights: 1 })
  expect(stillMissing({ startDate: '2027-05-12', endDate: '2027-05-12' }, [], [], '2027-01-01')).toEqual({ days: 1, nights: 0 })
})
