import { expect, it } from 'vitest'
import type { Booking } from '../../lib/types'
import { newBooking } from '../bookings/bookingOps'
import { newItem } from '../plan/planOps'
import { calendarDays, calendarWeeks, hoursShown, sideBySide } from './calendar'

const bare = (id: string, at: number, until: number) => ({ id, title: id, booking: null, at, until, isSet: true })
const booking = (patch: Partial<Booking>): Booking => ({ ...newBooking('flight', '2027-05-12', '2027-05-14'), ...patch })
const trip = (patch: object) => ({ startDate: '2027-05-12', endDate: '2027-05-14', items: [], bookings: [], ...patch })

it('puts only what overlaps side by side', () => {
  const lanes = sideBySide([bare('a', 600, 700), bare('b', 650, 720), bare('c', 700, 760), bare('d', 900, 960)])
  expect(lanes.map(({ id, lane, lanes }) => [id, lane, lanes])).toEqual([['a', 0, 2], ['b', 1, 2], ['c', 0, 2], ['d', 0, 1]])
})

it('counts a short stop as long as its name needs', () => {
  expect(sideBySide([bare('a', 600, 605), bare('b', 610, 700)]).map((e) => e.lanes)).toEqual([2, 2])
})

it('shows set times as given and marks estimates', () => {
  const items = [
    { ...newItem({ title: 'Castle', type: 'sight', dayIndex: 0, time: '09:10' }), position: 1, visitMinutes: 60 },
    { ...newItem({ title: 'Square', type: 'sight', dayIndex: 0 }), position: 2 },
    { ...newItem({ title: 'Someday', type: 'sight', dayIndex: null }), position: 3 },
  ]
  const [first, second] = calendarDays(trip({ items }), [])
  expect(first?.entries.map((e) => [e.title, e.at, e.until, e.isSet])).toEqual([['Castle', 550, 610, true], ['Square', 610, 700, false]])
  expect(second?.entries).toEqual([])
})

it('cuts a night flight at midnight', () => {
  const flight = booking({ id: 'f', title: 'ATH LIS', startDate: '2027-05-12', startTime: '22:00', endDate: '2027-05-13', endTime: '01:30' })
  const [first, second] = calendarDays(trip({ bookings: [flight] }), [])
  expect(first?.entries.map((e) => [e.at, e.until, e.when])).toEqual([[1320, 1440, '22:00, arrives Thu 01:30']])
  expect(second?.entries.map((e) => [e.at, e.until, e.when])).toEqual([[0, 90, 'Arrives 01:30']])
})

it('keeps room for a flight that lands before it left', () => {
  const flight = booking({ startDate: '2027-05-12', startTime: '11:00', endDate: '2027-05-12', endTime: '10:30' })
  expect(calendarDays(trip({ bookings: [flight] }), [])[0]?.entries[0]).toMatchObject({ at: 660, until: 690 })
})

it('keeps stays and tickets without a time at the top', () => {
  const stay = booking({ kind: 'stay', title: 'Inn', startDate: '2027-05-12', startTime: '15:00', endDate: '2027-05-14' })
  const train = booking({ kind: 'train', title: 'Train', startDate: '2027-05-13', endDate: '2027-05-13' })
  const days = calendarDays(trip({ bookings: [stay, train] }), [])
  expect(days.map((d) => d.top.map((b) => b.label))).toEqual([['Check in'], ['Staying', 'Train'], ['Check out']])
  expect(days.every((d) => d.entries.length === 0)).toBe(true)
})

it('makes rows of seven days, all with the hours the trip needs', () => {
  const items = [{ ...newItem({ title: 'Bar', type: 'food', dayIndex: 8, time: '21:30' }), position: 1, visitMinutes: 60 }]
  const days = calendarDays(trip({ endDate: '2027-05-20', items }), [])
  expect(calendarWeeks(days).map((w) => w.length)).toEqual([7, 2])
  expect(hoursShown(days)).toEqual({ from: 540, to: 1380 })
})
