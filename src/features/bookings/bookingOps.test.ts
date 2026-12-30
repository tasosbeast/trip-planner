import { expect, it } from 'vitest'
import type { Booking } from '../../lib/types'
import { bookingsOnDay, checkFile, flightStatusUrl, isOutsideTrip, newBooking, storedFile, stayFrom } from './bookingOps'
import { newItem } from '../plan/planOps'

const stay = { ...newBooking('stay', '2027-05-12', '2027-05-14'), id: 'stay', title: 'Hotel', startTime: '15:00', endTime: '11:00' }
const flight = { ...newBooking('flight', '2027-05-12', '2027-05-14'), id: 'flight', title: 'A3 750', startTime: '07:10', endTime: '09:30' }
const labels = (date: string, ...bookings: Booking[]) =>
  bookingsOnDay(bookings, date).map((b) => `${b.booking.title}/${b.label}/${b.time}`)

it('shows a stay on the day it starts, every night, and the day it ends', () => {
  expect(labels('2027-05-11', stay)).toEqual([])
  expect(labels('2027-05-12', stay)).toEqual(['Hotel/Check in/15:00'])
  expect(labels('2027-05-13', stay)).toEqual(['Hotel/Staying/null'])
  expect(labels('2027-05-14', stay)).toEqual(['Hotel/Check out/by 11:00'])
  expect(labels('2027-05-15', stay)).toEqual([])
})

it('shows a day flight once and an overnight flight on both days', () => {
  expect(labels('2027-05-12', flight)).toEqual(['A3 750/Flight/07:10 to 09:30'])
  const overnight = { ...flight, endDate: '2027-05-13' }
  expect(labels('2027-05-12', overnight)).toEqual(['A3 750/Departs/07:10'])
  expect(labels('2027-05-13', overnight)).toEqual(['A3 750/Arrives/09:30'])
})

it('orders a day by time, with unknown times last', () => {
  const noTime = { ...flight, title: 'Ferry', startTime: null, endTime: null }
  expect(labels('2027-05-12', noTime, stay, flight).map((l) => l.split('/')[0])).toEqual(['A3 750', 'Hotel', 'Ferry'])
})

it('starts a new stay with at least one night, even on a one-day trip', () => {
  expect(newBooking('stay', '2027-12-31', '2027-12-31')).toMatchObject({ startDate: '2027-12-31', endDate: '2028-01-01' })
  expect(newBooking('flight', '2027-05-12', '2027-05-14')).toMatchObject({ startDate: '2027-05-12', endDate: '2027-05-12' })
})

it('marks bookings that fall outside the trip', () => {
  expect(isOutsideTrip(stay, '2027-05-12', '2027-05-14')).toBe(false)
  expect(isOutsideTrip(stay, '2027-05-13', '2027-05-20')).toBe(true)
  expect(isOutsideTrip(stay, '2027-06-12', '2027-06-14')).toBe(true)
  // Flying home past midnight, or leaving the night before, is normal.
  const late = { ...flight, startDate: '2027-05-14', endDate: '2027-05-15' }
  expect(isOutsideTrip(late, '2027-05-12', '2027-05-14')).toBe(false)
  expect(isOutsideTrip(late, '2027-05-15', '2027-05-20')).toBe(false)
  expect(isOutsideTrip(late, '2027-05-16', '2027-05-20')).toBe(true)
})

it('accepts tickets and photos up to 10 MB and explains a refusal', () => {
  const file = (name: string, type: string, size = 10) => {
    const f = new File(['x'], name, { type })
    Object.defineProperty(f, 'size', { value: size })
    return f
  }
  expect(checkFile(file('Εισιτήριο.pdf', 'application/pdf'))).toBeNull()
  // Windows does not tell browsers what a HEIC photo is.
  expect(checkFile(file('IMG_1.HEIC', ''))).toBeNull()
  expect(checkFile(file('page.html', 'text/html'))).toMatch(/page\.html.*PDF/)
  expect(checkFile(file('big.pdf', 'application/pdf', 10 * 1024 * 1024 + 1))).toMatch(/10 MB/)
  expect(checkFile(file('none.pdf', 'application/pdf', 0))).toMatch(/empty/)
})

it('offers a status search only for something that looks like a flight number', () => {
  expect(flightStatusUrl({ ...flight, title: 'a3 750 to Lisbon' })).toBe('https://www.google.com/search?q=A3+750+flight+status')
  expect(flightStatusUrl({ ...flight, title: 'Home' })).toBeNull()
  expect(flightStatusUrl({ ...flight, kind: 'train', title: 'IC 20' })).toBeNull()
})

it('never uses the original file name as the storage path', () => {
  const stored = storedFile('trip-1', new File(['x'], '../Εισιτήριο.pdf', { type: 'application/pdf' }))
  expect(stored.path).toMatch(/^trip-1\/[0-9a-f-]{36}\.pdf$/)
  expect(stored.name).toBe('../Εισιτήριο.pdf')
})

it('makes a stay of a stop, with a night inside the trip', () => {
  const stop = { ...newItem({ title: 'Breeze', type: 'stay', coords: { lat: 1, lng: 2 }, address: 'Beach', dayIndex: 1, time: '18:00' }), plannedCost: 9000, visitMinutes: 480 }
  const from = (dayIndex: number | null) => stayFrom({ ...stop, dayIndex }, '2027-05-12', '2027-05-15')
  expect(from(1)).toMatchObject({ kind: 'stay', title: 'Breeze', address: 'Beach', coords: { lat: 1, lng: 2 }, cost: 9000, startDate: '2027-05-13', startTime: '18:00', endDate: '2027-05-14' })
  expect(from(3)).toMatchObject({ startDate: '2027-05-14', endDate: '2027-05-15' })
  expect(from(null)).toMatchObject({ startDate: '2027-05-12', endDate: '2027-05-15' })
})
