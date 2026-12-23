import { expect, it } from 'vitest'
import type { TravelMode } from './types'
import { formatMinutes, travelMinutes } from './travelTime'

it('gives believable times for known journeys', () => {
  // Rossio to Sintra by train is about 40 minutes on the timetable.
  const train = travelMinutes(23.2, 'train')
  expect(train).toBeGreaterThanOrEqual(35)
  expect(train).toBeLessThanOrEqual(55)
  // Athens to Thessaloniki by car is about 5 hours.
  const car = travelMinutes(302, 'car')
  expect(car).toBeGreaterThanOrEqual(270)
  expect(car).toBeLessThanOrEqual(340)
  expect(travelMinutes(1, 'walk')).toBe(15)
})

it('never says a longer journey is quicker', () => {
  const modes: TravelMode[] = ['walk', 'bike', 'metro', 'tram', 'bus', 'train', 'car', 'taxi', 'ferry', 'plane']
  for (const mode of modes) {
    let last = 0
    for (let km = 0; km < 800; km += 0.5) {
      const minutes = travelMinutes(km, mode)
      expect(minutes, `${mode} ${km}`).toBeGreaterThanOrEqual(Math.max(last, 1))
      last = minutes
    }
  }
})

it('writes minutes and hours', () => {
  expect(formatMinutes(8)).toBe('8 min')
  expect(formatMinutes(60)).toBe('1 h')
  expect(formatMinutes(85)).toBe('1 h 25 min')
})
