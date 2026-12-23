import type { StyleSpecification } from 'maplibre-gl'
import { expect, it } from 'vitest'
import { nightStyle } from './mapTheme'

const source = { type: 'vector' as const, url: 'x' }
const base: StyleSpecification = {
  version: 8,
  sources: { openmaptiles: source },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#000' } },
    { id: 'water', type: 'fill', source: 'openmaptiles', paint: { 'fill-color': '#000', 'fill-antialias': false } },
    { id: 'unknown', type: 'fill', source: 'openmaptiles', paint: { 'fill-color': '#abc' } },
  ],
}

it('recolours known layers, keeps the rest, and adds 3D buildings', () => {
  const [background, water, unknown, buildings] = nightStyle(base).layers
  expect(background?.paint).toEqual({ 'background-color': '#0b1230' })
  expect(water?.paint).toEqual({ 'fill-color': '#13255a', 'fill-antialias': false })
  expect(unknown).toEqual(base.layers[2])
  expect(buildings?.id).toBe('buildings-3d')
})

it('skips 3D buildings when the map data source is missing', () => {
  expect(nightStyle({ ...base, sources: {} }).layers).toHaveLength(3)
})
