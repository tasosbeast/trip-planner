import { expect, it } from 'vitest'
import { newBooking } from '../bookings/bookingOps'
import { firstSteps } from './firstSteps'
import { newItem } from './planOps'

const DATES = { startDate: '2027-05-12', endDate: '2027-05-15' }
const TODAY = '2027-01-01'
const flight = newBooking('flight', DATES.startDate, DATES.endDate)
const stay = newBooking('stay', DATES.startDate, DATES.endDate)
const places = (count: number, dayIndex: number | null = null) => Array.from({ length: count }, (_, i) => newItem({ title: `Place ${i}`, dayIndex }))

it('begins with everything still to do', () => {
  expect(firstSteps({ ...DATES, items: [], bookings: [] }, TODAY)).toEqual({ travel: false, stay: false, places: 0, isReady: false })
})

it('ticks off what is there', () => {
  expect(firstSteps({ ...DATES, items: places(2), bookings: [flight] }, TODAY)).toEqual({ travel: true, stay: false, places: 2, isReady: false })
  // A place to sleep can also be a stop. It is not one of the places to see.
  expect(firstSteps({ ...DATES, items: [newItem({ title: 'At a friend', type: 'stay' })], bookings: [] }, TODAY)).toMatchObject({ stay: true, places: 0 })
})

it('asks for no stay on a trip of one day', () => {
  expect(firstSteps({ startDate: '2027-05-12', endDate: '2027-05-12', items: places(3), bookings: [flight] }, TODAY)).toMatchObject({ stay: null, isReady: true })
})

it('points to the empty days when all of it is there, and then leaves', () => {
  const bookings = [flight, stay]
  expect(firstSteps({ ...DATES, items: places(3), bookings }, TODAY)?.isReady).toBe(true)
  expect(firstSteps({ ...DATES, items: [...places(3), ...places(1, 0)], bookings }, TODAY)).toBeNull()
})

it('stays away once the plan is under way, or the trip has begun', () => {
  expect(firstSteps({ ...DATES, items: places(6, 1), bookings: [] }, TODAY)).toBeNull()
  expect(firstSteps({ ...DATES, items: [], bookings: [] }, '2027-05-11')).not.toBeNull()
  expect(firstSteps({ ...DATES, items: [], bookings: [] }, '2027-05-12')).toBeNull()
})
