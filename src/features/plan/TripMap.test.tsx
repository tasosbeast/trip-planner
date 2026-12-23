import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { PlanScreen } from './PlanScreen'
import { sampleTrip } from './sampleTrip'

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
  expect(screen.getByRole('status')).toHaveTextContent('The map could not load')
  expect(screen.getByRole('button', { name: /São Jorge Castle/ })).toBeVisible()
})
