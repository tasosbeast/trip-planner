import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render as renderPlain, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { expect, it, vi } from 'vitest'
import { PlanScreen } from './PlanScreen'
import { sampleTrip } from './sampleTrip'

// Not answering: the plan falls back to estimates.
vi.stubGlobal('fetch', () => new Promise(() => {}))
const render = (screen: ReactElement) => renderPlain(<QueryClientProvider client={new QueryClient()}>{screen}</QueryClientProvider>)

vi.mock('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url', () => ({ default: '' }))
vi.mock('maplibre-gl', () => ({
  Map: class {
    constructor() {
      throw new Error('WebGL unavailable')
    }
  },
  setWorkerUrl: () => {},
}))

it('keeps the plan usable and explains when the map cannot start', () => {
  render(<PlanScreen trip={sampleTrip} />)
  expect(screen.getByText(/The map could not load/)).toHaveAttribute('role', 'status')
  expect(screen.getByRole('button', { name: /São Jorge Castle/ })).toBeVisible()
})
