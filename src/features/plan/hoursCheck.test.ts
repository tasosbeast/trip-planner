import { expect, it } from 'vitest'
import { readHours } from '../../lib/readHours'
import type { PlanItem } from '../../lib/types'
import { hoursProblems, hoursToCheck } from './hoursCheck'
import { planDays } from './planDays'
import { newItem } from './planOps'

// Monday to Thursday.
const dates = ['2027-05-10', '2027-05-11', '2027-05-12', '2027-05-13']
const open = (text: string, checkedOn: string | null = '2027-05-01') => ({ ...readHours(text)!.hours, checkedOn })
const stop = (id: string, extra: Partial<PlanItem>): PlanItem => ({ ...newItem({ title: id, type: 'sight' }), id, dayIndex: 0, ...extra })
const problem = (extra: Partial<PlanItem>) => hoursProblems([stop('a', extra)], [], dates).get('a')

it('warns about a closed day and offers the nearest open one', () => {
  expect(problem({ hours: open('Daily 9:00-17:00, closed on Mondays') })).toEqual({ text: 'Closed on Mondays', time: null, day: 1 })
  expect(problem({ hours: { ...open('Daily 9:00-17:00'), closedOn: ['2027-05-10'] } })?.text).toBe('Closed on 10 May')
})

it('warns about your own times that do not work, with one that does', () => {
  const hours = open('Daily 10:00-17:00')
  expect(problem({ hours, time: '17:10' })).toMatchObject({ text: 'Closes 17:00, and you arrive 17:10', time: '15:30' })
  expect(problem({ hours, time: '09:00' })).toMatchObject({ text: 'Opens 10:00, and you arrive 09:00', time: '10:00' })
  expect(problem({ hours, time: '16:20', visitMinutes: 90 })).toMatchObject({ text: 'Closes 17:00, 40 min after you arrive, and you plan 90 min', time: '15:30' })
  expect(problem({ hours: { ...hours, lastEntry: '16:00' }, time: '16:10' })).toMatchObject({ text: 'Last entry 16:00, and you arrive 16:10', time: '15:30' })
  expect(problem({ hours, time: '11:00' })).toBeUndefined()
})

it('follows the day when a stop has no time of its own, and only warns when it is too late', () => {
  const late = hoursProblems([stop('tour', { time: '13:00', visitMinutes: 240 }), stop('a', { position: 1, hours: open('Daily 9:00-16:00') })], [], dates)
  expect(late.get('a')).toMatchObject({ text: 'Closes 16:00, and you get there about 17:00', time: null })
  expect(problem({ hours: open('Daily 14:00-18:00') })).toBeUndefined()
})

it('never calls unknown hours open or closed, and marks what nobody confirmed', () => {
  expect(problem({ time: '03:00' })).toBeUndefined()
  expect(problem({ hours: open('Tuesday 9:00-17:00'), time: '03:00' })).toBeUndefined()
  expect(problem({ hours: open('Monday closed', null) })?.text).toBe('Closed on Mondays (hours not confirmed)')
})

it('lists what to check, and old answers only right before the trip', () => {
  const items = [stop('none', {}), stop('map', { position: 1, hours: open('Daily 9-17', null) }), stop('ok', { position: 2, hours: open('Daily 9-17', '2027-03-01') }), stop('idea', { dayIndex: null }), stop('bus', { type: 'transport' })]
  expect(hoursToCheck(items, dates, '2027-03-05').map((c) => c.item.id)).toEqual(['none', 'map'])
  expect(hoursToCheck(items, dates, '2027-05-01').map((c) => c.item.id)).toEqual(['none', 'map', 'ok'])
})

const plan = (items: PlanItem[]) => planDays({ items, bookings: [], skippedMeals: [], startDate: dates[0]!, endDate: dates[1]!, today: '2027-01-01', pace: 'normal', rearrange: false })
const at = { lat: 38.71, lng: -9.14 }

it('plans a stop only on a day it is open, waiting for the doors', () => {
  const p = plan([stop('a', { dayIndex: null, coords: at, hours: open('Tue 15:00-18:00, Mon closed') })])
  expect(p.days.map((d) => [d.dayIndex, d.stops[0]!.start])).toEqual([[1, 900]])
  expect(plan([stop('a', { dayIndex: null, coords: at, hours: open('Mon-Tue closed') })]).left[0]?.reason).toContain('closed on every day')
})

it('takes a stop after midnight as the same evening', () => {
  const items = [stop('dinner', { type: 'food', time: '21:00' }), stop('bar', { position: 1, time: '01:00', hours: open('Daily 18:00-03:00') })]
  expect(hoursProblems(items, [], dates).get('bar')).toBeUndefined()
})
