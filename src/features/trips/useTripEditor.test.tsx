import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { expect, it, vi } from 'vitest'
import type { PlanItem } from '../../lib/types'
import { newItem } from '../plan/planOps'
import { useTripEditor } from './useTripEditor'

const api = vi.hoisted(() => ({
  arrangeStops: vi.fn(), deleteItem: vi.fn(() => Promise.resolve()), insertItem: vi.fn(() => Promise.resolve()),
  moveItemTo: vi.fn(() => Promise.resolve()), saveItem: vi.fn(() => Promise.resolve()),
}))
vi.mock('./itemsApi', () => api)

const key = ['items', 'trip']
const stop = (id: string, position: number): PlanItem => ({ ...newItem({ title: id, type: 'sight' }), id, dayIndex: 0, position })

it('puts a stop back in its place when its removal is undone at once', async () => {
  const client = new QueryClient()
  const items = [stop('a', 0), stop('b', 1), stop('c', 2)]
  client.setQueryData(key, items)
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  const { result } = renderHook(() => useTripEditor('trip', key), { wrapper })
  const { editor } = result.current

  act(() => {
    editor.remove('b')
    editor.add(items[1]!)
    editor.move('b', 0, 'c')
  })
  await waitFor(() => expect(api.moveItemTo).toHaveBeenCalledWith('b', 0, 'c'))
  expect(client.getQueryData<PlanItem[]>(key)?.toSorted((x, y) => x.position - y.position).map((i) => i.id)).toEqual(['a', 'b', 'c'])
})

it('does not save a move that changes nothing', () => {
  api.moveItemTo.mockClear()
  const client = new QueryClient()
  client.setQueryData(key, [stop('a', 0), stop('b', 1)])
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  const { result } = renderHook(() => useTripEditor('trip', key), { wrapper })
  act(() => result.current.editor.move('a', 0, 'b'))
  expect(client.isMutating()).toBe(0)
})
