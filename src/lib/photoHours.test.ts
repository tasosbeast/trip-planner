import { expect, it } from 'vitest'
import { compareReadings, textOf, toRows, type Word } from './photoHours'

const word = (text: string, x: number, y: number): Word => ({ text, bbox: { x0: x, y0: y, x1: x + 50, y1: y + 20 } })

it('joins days with the hours next to them', () => {
  expect(textOf(toRows([word('Monday', 0, 0), word('Sunday', 0, 40), word('9-5', 200, 3), word('Closed', 200, 38)]))).toBe('Monday 9-5\nSunday Closed')
})

it('points out days where the two readings differ', () => {
  const read = compareReadings('Mon - Fri 9:00 - 18:00\nSat 10:00 - 16:00', 'Mon - Fri 0:00 - 18:00\nSat 10:00 - 16:00')
  expect(read?.doubtful).toEqual([0, 1, 2, 3, 4])
  expect(read?.hours.week[0]).toEqual([['09:00', '18:00']])
})

it('takes a day only one reading found, and points it out', () => {
  expect(compareReadings('Mon 9:00-17:00', 'Mon 9:00-17:00\nTue closed')).toMatchObject({ doubtful: [1], hours: { week: [[['09:00', '17:00']], [], null, null, null, null, null] } })
  expect(compareReadings('blur', '')).toBeNull()
})

it('reads AM and PM written with Greek letters', () => {
  expect(compareReadings('Monday 9 ΑΜ-5 ΡΜ', 'Monday 9 AM-5PM')).toMatchObject({ doubtful: [], hours: { week: [[['09:00', '17:00']], null, null, null, null, null, null] } })
})
