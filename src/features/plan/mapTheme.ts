import type { LayerSpecification, StyleSpecification } from 'maplibre-gl'

export const STYLE_URL = 'https://tiles.openfreemap.org/styles/dark'

const LAND = '#0b1230'
const WATER = '#13255a'
const ROAD = '#2b3866'
const MAIN_ROAD = '#42539a'

const FILLS: Record<string, string> = {
  water: WATER,
  landcover_ice_shelf: '#0e1638',
  landcover_glacier: '#0e1638',
  landuse_residential: '#0e1638',
  landuse_park: '#102b3c',
  building: '#0f1739',
  road_area_pier: LAND,
  'aeroway-area': '#0e1638',
}

const LINES: Record<string, string> = {
  waterway: WATER,
  highway_path: ROAD,
  highway_minor: ROAD,
  highway_major_casing: LAND,
  highway_major_inner: MAIN_ROAD,
  highway_major_subtle: ROAD,
  highway_motorway_casing: LAND,
  highway_motorway_inner: MAIN_ROAD,
  highway_motorway_subtle: ROAD,
  road_pier: ROAD,
  'aeroway-taxiway': ROAD,
  'aeroway-runway-casing': LAND,
  'aeroway-runway': ROAD,
  boundary_state: ROAD,
  'boundary_country_z0-4': MAIN_ROAD,
  'boundary_country_z5-': MAIN_ROAD,
  railway: ROAD,
  railway_transit: ROAD,
  railway_minor: ROAD,
  railway_dashline: LAND,
  railway_transit_dashline: LAND,
  railway_minor_dashline: LAND,
}

const BUILDINGS: LayerSpecification = {
  id: 'buildings-3d',
  type: 'fill-extrusion',
  source: 'openmaptiles',
  'source-layer': 'building',
  minzoom: 13.5,
  paint: {
    'fill-extrusion-color': '#1a2453',
    'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
    'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
    'fill-extrusion-opacity': 0.5,
  },
}

function recolour(layer: LayerSpecification): LayerSpecification {
  const { id } = layer
  if (layer.type === 'background') return { ...layer, paint: { ...layer.paint, 'background-color': LAND } }
  if (layer.type === 'fill' && FILLS[id]) return { ...layer, paint: { ...layer.paint, 'fill-color': FILLS[id] } }
  if (layer.type === 'line' && LINES[id]) return { ...layer, paint: { ...layer.paint, 'line-color': LINES[id] } }
  if (layer.type === 'symbol') {
    const text = id.startsWith('place_') ? '#aab8e6' : '#7384bd'
    return { ...layer, paint: { ...layer.paint, 'text-color': text, 'text-halo-color': LAND } }
  }
  return layer
}

/**
 * Recolours OpenFreeMap's near-black style to the app's night blue and raises the buildings.
 * Applied before the first frame, so a slow device never shows the original colours.
 */
export function nightStyle(style: StyleSpecification): StyleSpecification {
  const layers = style.layers.map(recolour)
  return { ...style, layers: style.sources.openmaptiles ? [...layers, BUILDINGS] : layers }
}
