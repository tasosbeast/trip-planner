import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import type { Trip } from '../../lib/types'
import { sampleTrip } from '../plan/sampleTrip'
import { TodayScreen } from './TodayScreen'

// Not answering: the ways fall back to estimates.
vi.stubGlobal('fetch', () => new Promise(() => {}))
afterEach(() => vi.useRealTimers())

function show(time: string, trip: Trip = sampleTrip, readOnly = false) {
  vi.useFakeTimers({ now: new Date(`2027-05-${time}:00`), toFake: ['Date'] })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/today']}>
        <Routes>
          <Route path="/today" element={<TodayScreen trip={trip} readOnly={readOnly} />} />
          <Route path="*" element={<p>The plan</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
const next = () => screen.getByRole('region', { name: /^Next/ })

it('gets you to the airport two hours before the flight', () => {
  show('15T14:30')
  expect(next()).toHaveTextContent('Lisbon to Athens')
  expect(next()).toHaveTextContent('Leaves at 19:10, be there 2 h before.')
  expect(next()).toHaveTextContent(/Leave by 16:\d\d/)
  expect(next()).toHaveTextContent('by taxi from Time Out Market')
  expect(within(next()).getByRole('button', { name: 'Open the ticket' })).toBeVisible()
  expect(screen.getByRole('region', { name: 'Also today' })).toHaveTextContent('Guesthouse in Baixa')
  expect(screen.queryByRole('region', { name: 'Tonight' })).toBeNull()
})

it('calls a time nobody set an estimate', () => {
  show('13T10:00')
  expect(next()).toHaveTextContent('Pastéis de Belém')
  expect(next()).toHaveTextContent('Leave about')
  expect(next()).toHaveTextContent('Planned for about')
  expect(screen.getByText(/By the plan you are at/)).toHaveTextContent('Jerónimos Monastery until about 11:00.')
})

it('offers to plan an empty day', () => {
  show('13T10:00', { ...sampleTrip, items: [] })
  expect(screen.getByRole('heading', { name: 'Nothing is planned for today' })).toBeVisible()
  expect(screen.getByRole('link', { name: 'Plan this day' })).toBeVisible()
})

it('offers no search for a meal without a connection', () => {
  show('13T10:00', { ...sampleTrip, items: sampleTrip.items.filter((i) => i.type !== 'food') }, true)
  expect(screen.getByText('No place for lunch yet')).toBeVisible()
  expect(screen.queryByRole('link', { name: 'Find a place' })).toBeNull()
})

it('goes to the plan on a day outside the trip', () => {
  show('20T10:00')
  expect(screen.getByText('The plan')).toBeVisible()
})
