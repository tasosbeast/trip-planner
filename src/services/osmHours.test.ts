import { expect, it } from 'vitest'
import { parseFound } from './osmHours'

const here = { lat: 38.7, lng: -9.1 }
const row = (lat: number, extratags: object | null) => ({ lat: String(lat), lon: '-9.1', extratags })

it('takes the entry with hours, and not one farther away', () => {
  const found = parseFound([row(38.7, null), row(38.701, { opening_hours: 'Tu-Su 10:00-18:00', website: 'museum.pt' }), row(38.72, { opening_hours: '24/7' })], here)
  expect(found?.hours?.week.slice(0, 2)).toEqual([[], [['10:00', '18:00']]])
  expect(found?.hours?.checkedOn).toBeNull()
  expect(found?.website).toBe('https://museum.pt/')
})

it('says when there is nothing, whatever comes back', () => {
  expect(parseFound([row(38.72, { opening_hours: '24/7' })], here)).toBeNull()
  expect(parseFound([row(38.7, { website: 'javascript:alert(1)' })], here)).toEqual({ hours: null, website: null })
  expect(parseFound({ error: 'busy' }, here)).toBeNull()
})
