import { describe, expect, it } from 'vitest'
import { parseHolidays } from '../../services/holidays'
import { allowanceFor, daysWithoutLeave, inYear, leaveInYear, monthCells, parseDays } from './yearOps'

it('lays out months from Monday, leap years included', () => {
  // 1 May 2027 is a Saturday.
  expect(monthCells(2027, 4).slice(0, 6)).toEqual([null, null, null, null, null, '2027-05-01'])
  expect(monthCells(2028, 1).at(-1)).toBe('2028-02-29')
  expect(monthCells(2027, 1).filter(Boolean)).toHaveLength(28)
  expect(Array.from({ length: 12 }, (_, m) => monthCells(2027, m)).flat().filter(Boolean)).toHaveLength(365)
})

describe('leave for a trip', () => {
  // Thursday to Tuesday over New Year.
  const trip = { startDate: '2026-12-31', endDate: '2027-01-05' }
  const holidays = new Set(['2027-01-01'])

  it('skips weekends and holidays, also across years', () => {
    expect(daysWithoutLeave(trip, holidays, {})).toEqual(['2026-12-31', '2027-01-04', '2027-01-05'])
    expect(daysWithoutLeave(trip, holidays, { '2026-12-31': 'full', '2027-01-04': 'half' })).toEqual(['2027-01-04', '2027-01-05'])
    expect([2025, 2026, 2027, 2028].map((y) => inYear(trip, y))).toEqual([false, true, true, false])
  })

  it('counts half days, each in its own year', () => {
    const leave = { '2026-12-31': 'full', '2027-01-04': 'half', '2027-01-05': 'full' } as const
    expect([leaveInYear(leave, 2026), leaveInYear(leave, 2027)]).toEqual([1, 1.5])
  })
})

it('carries the allowance forward, never back', () => {
  const known = { 2025: 20, 2027: 25 }
  expect(allowanceFor(known, 2026)).toEqual({ days: 20, from: 2025 })
  expect(allowanceFor(known, 2030)).toEqual({ days: 25, from: 2027 })
  expect(allowanceFor(known, 2024)).toBeNull()
  expect(allowanceFor({ 2027: 0 }, 2027)).toEqual({ days: 0, from: 2027 })
})

it('reads whole and half days only', () => {
  expect(['25', ' 22,5 ', '0', '22.0'].map(parseDays)).toEqual([25, 22.5, 0, 22])
  expect(['', '-1', '2.3', '400', 'many'].map(parseDays)).toEqual([null, null, null, null, null])
})

it('joins holidays on one day and ignores what is not a day off', () => {
  const row = (date: string, name: string, nationalHoliday = true, holidayTypes = ['Public']) => ({ date, name, nationalHoliday, holidayTypes })
  expect(parseHolidays([
    row('2027-03-25', 'Annunciation'), row('2027-03-25', 'Independence Day'), row('2027-01-01', "New Year's Day"),
    row('2027-01-06', 'Epiphany', false), row('2027-02-14', 'Valentine', true, ['Observance']), { name: 'broken' }, null,
  ])).toEqual([
    { date: '2027-01-01', name: "New Year's Day", everywhere: true },
    { date: '2027-01-06', name: 'Epiphany', everywhere: false },
    { date: '2027-03-25', name: 'Annunciation, Independence Day', everywhere: true },
  ])
  expect(parseHolidays({ error: 'x' })).toEqual([])
})
