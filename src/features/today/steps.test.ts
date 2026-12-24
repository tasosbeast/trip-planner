import { expect, it } from 'vitest'
import { clock } from '../plan/meals'
import { sampleTrip } from '../plan/sampleTrip'
import { tripLegs, type Leg } from '../plan/useLegs'
import { dayNow, daySteps, leaveFor, staysOn, whereInDay } from './steps'

const legs = (trip = sampleTrip): Leg[] => tripLegs(trip.items, trip.bookings, trip.startDate).map((l) => ({ ...l, route: null }))
const steps = (day: number, trip = sampleTrip) => daySteps(trip, legs(trip).filter((l) => l.day === day), day, `2027-05-${12 + day}`)
const at = (time: string) => new Date(`2027-05-${time}:00`)
const titles = (list: { title: string }[]) => list.map((s) => s.title)

it('knows which day of the trip it is', () => {
  expect(dayNow(sampleTrip, at('13T11:00'))).toEqual({ day: 1, date: '2027-05-13', minute: 660 })
  expect(dayNow(sampleTrip, at('11T23:59'))).toBeNull()
  expect(dayNow(sampleTrip, at('16T10:00'))).toBeNull()
})

it('stays on the evening before while a stop after midnight is ahead', () => {
  const bar = { ...sampleTrip.items[0]!, id: 'bar', title: 'Bar', dayIndex: 3, position: 9, time: '01:00' }
  const dinner = { ...bar, id: 'dinner', title: 'Dinner', position: 8, time: '21:00' }
  const trip = { ...sampleTrip, bookings: [], items: [...sampleTrip.items, dinner, bar] }
  expect(dayNow(trip, at('16T00:30'))).toEqual({ day: 3, date: '2027-05-15', minute: 1470 })
  expect(whereInDay(steps(3, trip), 1470).next?.title).toBe('Bar')
  expect(whereInDay(steps(3, trip), clock('09:00')).next?.title).toBe('Gulbenkian Museum')
  expect(dayNow(trip, at('16T04:00'))).toBeNull()
})

it('tells what is on, what is next and what is behind you', () => {
  const day = steps(1)
  expect(whereInDay(day, clock('08:00'))).toMatchObject({ earlier: [], current: null, next: { title: 'Jerónimos Monastery' } })
  const eleven = whereInDay(day, clock('10:00'))
  expect(eleven.current?.title).toBe('Jerónimos Monastery')
  expect(eleven.next?.title).toBe('Pastéis de Belém')
  expect(titles(eleven.later)).toEqual(['Belém Tower', 'MAAT museum'])
  const night = whereInDay(day, clock('23:00'))
  expect(night).toMatchObject({ current: null, next: null, later: [] })
  expect(night.earlier).toHaveLength(4)
})

it('says when to leave for a set time, and that you are late', () => {
  const maat = steps(1).find((s) => s.title === 'MAAT museum')!
  expect(maat.way).toMatchObject({ mode: 'bus', fromName: 'Belém Tower', isMeasured: false })
  const way = maat.way!.minutes
  const leave = leaveFor(maat, clock('14:00'))
  expect(leave).toMatchObject({ kind: 'by', isSet: true })
  const by = leave?.kind === 'by' ? leave.at : 0
  expect(by + way).toBeLessThanOrEqual(clock('16:00'))
  expect(by + way).toBeGreaterThan(clock('15:54'))
  expect(leaveFor(maat, clock('15:55'))).toEqual({ kind: 'now', arrive: clock('15:55') + way, isLate: true })
  // Not late for a time nobody set.
  const cafe = steps(1).find((s) => s.title === 'Pastéis de Belém')!
  expect(leaveFor(cafe, cafe.at)).toMatchObject({ kind: 'now', isLate: false })
})

it('starts the day from where you slept, and ends it in time for the flight', () => {
  expect(steps(1)[0]?.way?.fromName).toBe('Guesthouse in Baixa')
  expect(steps(0).map((s) => s.title)[0]).toBe('Athens to Lisbon')
  expect(steps(0)[1]?.way?.fromName).toBe('Lisbon (LIS)')
  const flight = steps(3).at(-1)!
  expect(flight).toMatchObject({ title: 'Lisbon to Athens', at: clock('19:10'), beThere: clock('17:10'), way: { mode: 'taxi', fromName: 'Time Out Market' } })
})

it('knows tonight’s bed, and that the last morning has none', () => {
  expect(titles(staysOn(sampleTrip.bookings, '2027-05-14'))).toEqual(['Guesthouse in Baixa'])
  expect(staysOn(sampleTrip.bookings, '2027-05-15')).toEqual([])
})
