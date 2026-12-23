import { expect, it } from 'vitest'
import { newBooking } from '../bookings/bookingOps'
import { missingMeals } from './meals'
import { newItem } from './planOps'

const stop = (id: string, time: string | null, type: 'sight' | 'food' = 'sight') => ({ ...newItem({ title: id, type, time, dayIndex: 0 }), id })
const ticket = (startDate: string, startTime: string, endDate: string, endTime: string) =>
  ({ ...newBooking('flight', startDate, startDate), startDate, startTime, endDate, endTime })
const day = { date: '2027-05-13', tripStart: '2027-05-12', tripEnd: '2027-05-15', bookings: [], skipped: [] }
const missing = (items: ReturnType<typeof stop>[], extra = {}) =>
  missingMeals({ ...day, items, ...extra }).map((m) => `${m.meal} before ${m.beforeId}`)

it('asks for both meals, each where it falls in the day', () => {
  expect(missing([stop('castle', '10:00'), stop('museum', '15:00'), stop('show', '21:00')])).toEqual(['lunch before museum', 'dinner before show'])
  expect(missing([stop('castle', '10:00')])).toEqual(['lunch before null', 'dinner before null'])
})

it('estimates where a meal falls when stops have no time', () => {
  // From 10:00, at 90 minutes each, the third stop would start at 13:00.
  expect(missing([stop('a', null), stop('b', null), stop('c', null)])[0]).toBe('lunch before c')
})

it('counts food stops by their time, or for the first empty meal', () => {
  expect(missing([stop('a', '10:00'), stop('taverna', '13:30', 'food')])).toEqual(['dinner before null'])
  expect(missing([stop('a', '10:00'), stop('taverna', '20:30', 'food')])).toEqual(['lunch before taverna'])
  expect(missing([stop('a', '10:00'), stop('market', null, 'food')])).toEqual(['dinner before null'])
  expect(missing([stop('x', null, 'food'), stop('y', null, 'food')])).toEqual([])
  // Breakfast is neither.
  expect(missing([stop('bakery', '08:30', 'food'), stop('a', '10:00')])).toEqual(['lunch before null', 'dinner before null'])
  // With no time of its own, but after an evening stop, it is dinner.
  expect(missing([stop('sunset', '18:00'), stop('grill', null, 'food')])).toEqual(['lunch before sunset'])
})

it('stays quiet on empty days and for meals marked as not needed', () => {
  expect(missing([])).toEqual([])
  expect(missing([stop('a', '10:00')], { skipped: ['dinner'] })).toEqual(['lunch before null'])
})

it('does not ask for meals before you land, after you leave or in the air', () => {
  const a = [stop('a', null)]
  const names = (date: string, flight: ReturnType<typeof ticket>) => missing(a, { date, bookings: [flight] }).map((m) => m.split(' ')[0])
  expect(names('2027-05-12', ticket('2027-05-12', '05:50', '2027-05-12', '08:20'))).toEqual(['lunch', 'dinner'])
  expect(names('2027-05-12', ticket('2027-05-12', '14:00', '2027-05-12', '17:00'))).toEqual(['dinner'])
  expect(names('2027-05-12', ticket('2027-05-12', '18:00', '2027-05-12', '22:00'))).toEqual([])
  expect(names('2027-05-15', ticket('2027-05-15', '19:10', '2027-05-16', '01:05'))).toEqual(['lunch'])
  expect(names('2027-05-15', ticket('2027-05-15', '12:30', '2027-05-15', '16:00'))).toEqual([])
  // Landing the next day, and flying between two places in the middle of a trip.
  expect(names('2027-05-13', ticket('2027-05-12', '23:55', '2027-05-13', '15:10'))).toEqual(['dinner'])
  expect(names('2027-05-13', ticket('2027-05-13', '11:00', '2027-05-13', '15:20'))).toEqual(['dinner'])
  // Leaving home at night and landing the next day: dinner is not on the trip yet.
  expect(names('2027-05-12', ticket('2027-05-12', '23:55', '2027-05-13', '15:10'))).toEqual([])
  // No times on the ticket: nothing to go by, so keep reminding.
  expect(names('2027-05-12', { ...ticket('2027-05-12', '', '2027-05-12', ''), startTime: null as never, endTime: null as never })).toEqual(['lunch', 'dinner'])
})
