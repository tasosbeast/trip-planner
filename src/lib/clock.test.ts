import { expect, test } from 'vitest'
import { isWholeClock, parseClock } from './clock'

test('reads a time the ways people write it', () => {
  const times = { '16:00': '16:00', '9:30': '09:30', '16.45': '16:45', 1600: '16:00', 930: '09:30', 9: '09:00', 16: '16:00', '4 pm': '16:00', '4:30μμ': '16:30', '12am': '00:00', '12 pm': '12:00', ' 0:05 ': '00:05' }
  for (const [text, time] of Object.entries(times)) expect(parseClock(text), text).toBe(time)
})

test('refuses what is not a time', () => {
  for (const text of ['', '24:00', '25', '1260', '9:5', 'noon', '13 pm', '16:00:00']) expect(parseClock(text), text).toBeNull()
})

test('knows when more may follow', () => {
  expect(['16:00', '9:30', '1600'].every(isWholeClock)).toBe(true)
  expect(['1', '16', '163', '16:3', ''].some(isWholeClock)).toBe(false)
})
