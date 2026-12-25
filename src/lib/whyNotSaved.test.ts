import { expect, it } from 'vitest'
import { whyNotSaved } from './whyNotSaved'

it('passes on a reached limit, and nothing else', () => {
  expect(whyNotSaved({ code: 'LIMIT', message: 'You have 50 trips.' }, 'Try again.')).toBe('You have 50 trips.')
  expect(whyNotSaved({ code: '23505', message: 'duplicate key value' }, 'Try again.')).toBe('Try again.')
  expect(whyNotSaved(null, 'Try again.')).toBe('Try again.')
})
