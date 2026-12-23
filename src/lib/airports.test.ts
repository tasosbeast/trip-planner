import { expect, it } from 'vitest'
import { airportLabel, loadAirports, searchAirports } from './airports'

const codes = async (text: string) => searchAirports(await loadAirports(), text).map((a) => a.code)

it('finds airports by code, city or name', async () => {
  expect((await codes('ath'))[0]).toBe('ATH')
  expect((await codes('Athens'))[0]).toBe('ATH')
  expect((await codes('bangkok')).slice(0, 2).sort()).toEqual(['BKK', 'DMK'])
  expect((await codes('suvarn'))[0]).toBe('BKK')
  expect(await codes('zurich')).toContain('ZRH')
  expect(await codes('q')).toEqual([])
})

it('names an airport by its city and code', async () => {
  const bangkok = (await loadAirports()).find((a) => a.code === 'BKK')!
  expect(airportLabel(bangkok)).toBe('Bangkok (BKK)')
  expect(bangkok.coords.lat).toBeCloseTo(13.69, 1)
})
