import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'
import { forgetOtherTrips, isKept } from './offline'

const client = (keys: unknown[][]) => {
  const queryClient = new QueryClient()
  keys.forEach((key) => queryClient.setQueryData(key, []))
  return queryClient
}
const keys = (queryClient: QueryClient) => queryClient.getQueryCache().getAll().map((q) => q.queryKey)

it('keeps trips and the year, but no searches or invitations', () => {
  const all = client([['trips', 'me'], ['items', 'me', 't1'], ['leave', 'me', 2027], ['places', 'rome'], ['invite', 'me', 't1'], ['invitation', 'me', 'token']])
  expect(all.getQueryCache().getAll().filter(isKept).map((q) => q.queryKey[0])).toEqual(['trips', 'items', 'leave'])
})

it('forgets trips you are no longer on, and nothing else', () => {
  const all = client([['trip', 'me', 't1'], ['trip', 'me', 't2'], ['money', 'me', 't2'], ['leave', 'me', 2027], ['trips', 'me']])
  forgetOtherTrips(all, 'me', ['t1'])
  expect(keys(all)).toEqual([['trip', 'me', 't1'], ['leave', 'me', 2027], ['trips', 'me']])
})
