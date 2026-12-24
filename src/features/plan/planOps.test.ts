import { expect, it } from 'vitest'
import type { PlanItem } from '../../lib/types'
import { addItem, moveItem, newItem, shiftDates, shiftDays, suggestMode } from './planOps'

const make = (id: string, dayIndex: number | null, position: number): PlanItem => ({
  ...newItem({ title: id }), id, dayIndex, position,
})
const items = [make('A', 0, 0), make('B', 0, 1), make('C', 0, 2), make('D', 2, 0), make('E', null, 0)]

/** Same notation as the database test, which checks the same moves. */
const layout = (list: PlanItem[]) =>
  [0, 1, 2, null]
    .map((day) => {
      const ids = list.filter((i) => i.dayIndex === day).sort((a, b) => a.position - b.position)
      return ids.length ? `${day ?? 'ideas'}:${ids.map((i) => i.id).join(',')}` : ''
    })
    .filter(Boolean)
    .join(' ')

it('moves stops the way the database does', () => {
  let list = moveItem(items, 'C', 0, 'A')
  expect(layout(list)).toBe('0:C,A,B 2:D ideas:E')
  list = moveItem(list, 'A', 2, 'D')
  expect(layout(list)).toBe('0:C,B 2:A,D ideas:E')
  list = moveItem(list, 'B', null, null)
  expect(layout(list)).toBe('0:C 2:A,D ideas:E,B')
  expect(list.filter((i) => i.dayIndex === 2).map((i) => i.position).sort()).toEqual([0, 1])
})

it('returns the same list when a stop is dropped where it was', () => {
  expect(moveItem(items, 'A', 0, 'B')).toBe(items)
  expect(moveItem(items, 'C', 0, null)).toBe(items)
  expect(moveItem(items, 'A', 0, 'A')).toBe(items)
})

it('adds a stop at the end of its day', () => {
  expect(layout(addItem(items, make('X', 0, -1)))).toBe('0:A,B,C,X 2:D ideas:E')
})

it('suggests walking only when it is close', () => {
  const castle = { lat: 38.7139, lng: -9.1335 }
  expect(suggestMode(castle, { lat: 38.7163, lng: -9.1316 })).toBe('walk')
  expect(suggestMode(castle, { lat: 38.7876, lng: -9.3906 })).toBeNull()
  expect(suggestMode(null, castle)).toBeNull()
})

it('puts an empty day in, and takes it out again', () => {
  const list = [{ dayIndex: 0 }, { dayIndex: 1 }, { dayIndex: 2 }, { dayIndex: null }]
  const dates = { startDate: '2027-05-10', endDate: '2027-05-12' }
  const more = shiftDays(list, { at: 1, by: 1 })
  expect(more.map((x) => x.dayIndex)).toEqual([0, 2, 3, null])
  expect(shiftDays(more, { at: 1, by: -1 })).toEqual(list)
  expect(shiftDates(dates, { at: 1, by: 1 })).toEqual({ ...dates, endDate: '2027-05-13' })
  // Before the first day, everything else keeps its date.
  expect(shiftDates(dates, { at: 0, by: 1 })).toEqual({ ...dates, startDate: '2027-05-09' })
  expect(shiftDates(shiftDates(dates, { at: 0, by: 1 }), { at: 0, by: -1 })).toEqual(dates)
})
