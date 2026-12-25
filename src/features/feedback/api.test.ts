import { expect, it } from 'vitest'
import { pageKind } from './api'

it('tells which page it is about, but not which trip', () => {
  expect(pageKind('/trips/3f0c1f6e-8f0e-4a53-9a39-0d9a5a3c1b11/budget')).toBe('/trips/…/budget')
  expect(pageKind('/year/2027')).toBe('/year/2027')
})
