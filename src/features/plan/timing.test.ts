import { expect, it } from 'vitest'
import type { PlanItem } from '../../lib/types'
import { newItem } from './planOps'
import { earliestTimes, isTooSoon, offeredTime, tooSoon } from './timing'
import type { Leg } from './useLegs'

const at = { lat: 13.75, lng: 100.49 }
const stop = (id: string, extra: Partial<PlanItem> = {}): PlanItem => ({ ...newItem({ title: id, type: 'sight' }), id, dayIndex: 0, ...extra })
/** A walk that takes this long along the roads. */
const walk = (id: string, minutes: number): Leg => ({ id, day: 0, date: '2027-01-04', from: at, to: at, fromName: '', toName: id, mode: 'walk', route: { km: 1, minutes, line: [] } })
const check = (items: PlanItem[], legs: Leg[]) => tooSoon(items, earliestTimes(items, legs))

it('counts the stay and the way before the next stop', () => {
  const museum = stop('Museum', { time: '11:00', visitMinutes: 60 })
  expect(check([museum, stop('Cafe', { time: '11:30' })], [walk('Cafe', 15)]).get('Cafe'))
    .toEqual({ text: 'You can be here at 12:15: 60 min at Museum and 15 min on the way', time: '12:15' })
  expect(check([museum, stop('Cafe', { time: '12:14' })], [walk('Cafe', 15)]).size).toBe(1)
  expect(check([museum, stop('Cafe', { time: '12:15' })], [walk('Cafe', 15)]).size).toBe(0)
})

it('counts through stops without a time, and offers the next five minutes', () => {
  const items = [stop('A', { time: '09:00', visitMinutes: 30 }), stop('B', { visitMinutes: 45 }), stop('C', { time: '10:00' })]
  expect(check(items, [walk('B', 10), walk('C', 4)]).get('C'))
    .toEqual({ text: 'You can be here at 10:29: 30 min at A, 10 min on the way, 45 min at B and 4 min on the way', time: '10:30' })
})

it('does not guess a stay, but still counts the way', () => {
  const items = [stop('A', { time: '11:00' }), stop('B', { time: '11:03' }), stop('C')]
  expect(earliestTimes(items, [walk('B', 4)]).get('B')?.at).toBe(11 * 60 + 4)
  expect(earliestTimes([stop('A'), stop('B', { time: '11:00' })], [walk('B', 4)]).size).toBe(0)
})

it('carries a delay on to the stops after it', () => {
  const items = [stop('A', { time: '11:00', visitMinutes: 60 }), stop('B', { time: '11:30', visitMinutes: 30 }), stop('C', { time: '12:10' })]
  expect(check(items, []).get('C')?.time).toBe('12:30')
})

it('lets an evening pass midnight, and knows when the day is over', () => {
  const bar = earliestTimes([stop('Dinner', { time: '22:30', visitMinutes: 60 }), stop('Bar')], [walk('Bar', 10)]).get('Bar')
  expect(isTooSoon('01:00', bar)).toBe(false)
  expect(isTooSoon('23:00', bar)).toBe(true)
  expect(offeredTime({ at: 1450, why: '' })).toBeNull()
})
