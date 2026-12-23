import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render as renderPlain, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { expect, it, vi } from 'vitest'
import { PlanScreen } from './PlanScreen'
import { sampleTrip } from './sampleTrip'

// Not answering: the plan falls back to estimates.
vi.stubGlobal('fetch', () => new Promise(() => {}))
const render = (screen: ReactElement) => renderPlain(<QueryClientProvider client={new QueryClient()}>{screen}</QueryClientProvider>)

// WebGL is unavailable in jsdom; this shows what the map is given.
vi.mock('./TripMap', () => ({
  TripMap: ({ focusedDay, selectedId }: { focusedDay: number | null; selectedId: string | null }) => (
    <output data-testid="map">{`day:${focusedDay} stop:${selectedId}`}</output>
  ),
}))

it('lists each day with its stops, and ideas separately', () => {
  render(<PlanScreen trip={sampleTrip} />)
  const first = screen.getByRole('region', { name: /Wednesday 12 May/ })
  expect(within(first).getByText('São Jorge Castle')).toBeVisible()
  expect(within(first).getByText('€75')).toBeVisible()
  const ideas = screen.getByRole('region', { name: 'Ideas' })
  expect(within(ideas).getByText('A fado night somewhere')).toBeVisible()
})

it('shows how you travel between stops', () => {
  render(<PlanScreen trip={sampleTrip} />)
  const friday = screen.getByRole('region', { name: /Friday 14 May/ })
  expect(within(friday).getByText('Train')).toBeVisible()
  expect(within(friday).getByText('23 km')).toBeVisible()
  expect(within(friday).getByText('Taxi')).toBeVisible()
  expect(within(friday).getByText('about 40 min')).toBeVisible()
  expect(within(friday).getByText(/^About .* of travel$/)).toBeVisible()
})

it('leaves out the travel total while a transport choice is missing', () => {
  const items = sampleTrip.items.map((i) => (i.id === 'roca' ? { ...i, travelMode: null } : i))
  render(<PlanScreen trip={{ ...sampleTrip, items }} />)
  const friday = screen.getByRole('region', { name: /Friday 14 May/ })
  expect(within(friday).queryByText(/of travel$/)).toBeNull()
})

it('selects a stop in the list and on the map', async () => {
  render(<PlanScreen trip={sampleTrip} />)
  const stop = screen.getByRole('button', { name: /Belém Tower/ })
  await userEvent.click(stop)
  expect(stop).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByTestId('map')).toHaveTextContent('stop:tower')
})

it('focuses a day on the map and releases it again', async () => {
  render(<PlanScreen trip={sampleTrip} />)
  const day = screen.getByRole('button', { name: /Friday 14 May/ })
  await userEvent.click(day)
  expect(screen.getByTestId('map')).toHaveTextContent('day:2')
  await userEvent.click(day)
  expect(screen.getByTestId('map')).toHaveTextContent('day:null')
})

it('switches between plan and map on a phone', async () => {
  render(<PlanScreen trip={sampleTrip} />)
  const map = screen.getByRole('button', { name: 'Map' })
  await userEvent.click(map)
  expect(map).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('main')).toHaveAttribute('data-view', 'map')
})
