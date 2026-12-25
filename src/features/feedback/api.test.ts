import { expect, it } from 'vitest'
import { deviceName, pageKind, pageName } from './api'

it('tells which page it is about, but not which trip', () => {
  expect(pageKind('/trips/3f0c1f6e-8f0e-4a53-9a39-0d9a5a3c1b11/budget')).toBe('/trips/…/budget')
  expect(pageKind('/year/2027')).toBe('/year/2027')
})

it('says where it was written in words', () => {
  expect(['/', '/trips/…', '/trips/…/today', '/year/2027', '/other'].map(pageName)).toEqual(['Your trips', 'Plan', 'Today', 'Year', '/other'])
  expect(deviceName('390x844 Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1')).toBe('iPhone, 390 by 844')
  expect(deviceName('412x915 Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile Safari/537.36')).toBe('Android phone, 412 by 915')
  expect(deviceName('something else')).toBe('Unknown device')
})
