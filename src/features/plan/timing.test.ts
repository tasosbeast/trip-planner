import { expect, it } from 'vitest'
import type { PlanItem } from '../../lib/types'
import { newItem } from './planOps'
import { arrivals, earliestTimes, guesses, isTooSoon, offeredTime, overlaps, tooSoon } from './timing'
import type { Leg } from './useLegs'

const DATE = '2027-01-04'
const at = { lat: 13.75, lng: 100.49 }
const stop = (id: string, extra: Partial<PlanItem> = {}): PlanItem => ({ ...newItem({ title: id, type: 'sight' }), id, dayIndex: 0, ...extra })
/** A walk that takes this long along the roads. */
const walk = (id: string, minutes: number): Leg => ({ id, day: 0, date: '2027-01-04', from: at, to: at, fromName: '', toName: id, mode: 'walk', route: { km: 1, minutes, line: [] } })
const check = (items: PlanItem[], legs: Leg[]) => tooSoon(items, earliestTimes(items, legs, DATE))

it('counts the stay and the way before the next stop', () => {
  const museum = stop('Museum', { time: '11:00', visitMinutes: 60 })
  expect(check([museum, stop('Cafe', { time: '11:30' })], [walk('Cafe', 15)]).get('Cafe'))
    .toEqual({ text: 'You can be here at 12:15: 1 h at Museum and 15 min on the way', time: '12:15' })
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
  expect(earliestTimes(items, [walk('B', 4)], DATE).get('B')?.at).toBe(11 * 60 + 4)
  expect(earliestTimes([stop('A'), stop('B', { time: '11:00' })], [walk('B', 4)], DATE).size).toBe(0)
})

it('carries a delay on to the stops after it', () => {
  const items = [stop('A', { time: '11:00', visitMinutes: 60 }), stop('B', { time: '11:30', visitMinutes: 30 }), stop('C', { time: '12:10' })]
  expect(check(items, []).get('C')?.time).toBe('12:30')
})

it('lets an evening pass midnight, and knows when the day is over', () => {
  const bar = earliestTimes([stop('Dinner', { time: '22:30', visitMinutes: 60 }), stop('Bar')], [walk('Bar', 10)], DATE).get('Bar')
  expect(isTooSoon('01:00', bar)).toBe(false)
  expect(isTooSoon('23:00', bar)).toBe(true)
  expect(offeredTime({ at: 1450, why: '' })).toBeNull()
})

/** 11:00 to 12:30, by the usual length of a visit. */
const tower = stop('Tower', { time: '11:00' })

it('offers a time after the usual length of what comes before, as the calendar shows it', () => {
  const cafe = earliestTimes([tower, stop('Cafe')], [walk('Cafe', 4)], DATE).get('Cafe')!
  expect(offeredTime(cafe)).toBe('12:35')
  expect(cafe.likely?.why).toBe('Tower until about 12:30 and 4 min on the way')
  expect(arrivals([tower, stop('Cafe')], [walk('Cafe', 4)], DATE).get('Cafe')?.arrive).toBe(12 * 60 + 34)
})

it('says what a set time overlaps, but still lets you choose it', () => {
  const cafe = stop('Cafe', { time: '12:00' })
  expect(overlaps([tower, cafe], [walk('Cafe', 4)], DATE).get('Cafe')).toEqual({ text: 'Overlaps Tower, about 11:00 to 12:30', time: '12:35' })
  expect(isTooSoon('12:00', earliestTimes([tower, cafe], [walk('Cafe', 4)], DATE).get('Cafe'))).toBe(false)
  // How long you stay is up to you, and then nothing is guessed.
  expect(overlaps([{ ...tower, visitMinutes: 45 }, cafe], [walk('Cafe', 4)], DATE).size).toBe(0)
  expect(overlaps([tower, stop('Cafe', { time: '12:30' })], [walk('Cafe', 4)], DATE).size).toBe(0)
})

it('guesses when you get to stops without a time, to the nearest five minutes', () => {
  const items = [stop('Palace', { time: '10:00', visitMinutes: 60 }), stop('Garden', { visitMinutes: 30 }), stop('Tower', { time: '15:00' })]
  expect([...guesses(items, [walk('Garden', 13), walk('Tower', 10)], DATE)]).toEqual([['Garden', '11:15']])
})
