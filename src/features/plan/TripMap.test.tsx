import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render as renderPlain, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { WalkMap } from '../walk/WalkMap'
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
afterEach(() => vi.restoreAllMocks())
/** jsdom draws nothing, so what the browser can do is said here. */
const graphics = (context: object | null) => vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)

it('keeps the plan usable and explains when the map cannot start', () => {
  graphics({ getExtension: () => null })
  render(<PlanScreen trip={sampleTrip} />)
  expect(screen.getByText(/The map could not load/)).toHaveAttribute('role', 'status')
  expect(screen.getByRole('button', { name: /São Jorge Castle/ })).toBeVisible()
})

it('says what to do when the browser cannot draw maps, where loading again would not help', () => {
  graphics(null)
  render(<PlanScreen trip={sampleTrip} />)
  expect(screen.getByText(/Turn on graphics acceleration/)).toHaveTextContent('Your plan still works.')
  expect(screen.queryByRole('button', { name: 'Load the map again' })).toBeNull()
})

it('says so on a walk too', () => {
  graphics(null)
  render(<WalkMap to={{ lat: 38.7, lng: -9.1 }} title="Castle" color="#fff" here={null} route={null} progress={null} follow={false} onMoved={() => {}} />)
  expect(screen.getByText(/Turn on graphics acceleration/)).toHaveTextContent('The directions still work.')
})
