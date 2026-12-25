import type { Feature } from 'geojson'
import { LngLatBounds, Map as MapLibreMap, Marker, type GeoJSONSource } from 'maplibre-gl'
import { useEffect, useRef, useState } from 'react'
import type { Coords } from '../../lib/types'
import type { WalkRoute } from '../../services/walk'
import { nightStyle, STYLE_URL } from '../plan/mapTheme'
import '../plan/mapWorker'
import { headingOn, splitAt, type Progress } from './progress'

type Props = {
  to: Coords
  title: string
  color: string
  here: Coords | null
  route: WalkRoute | null
  progress: Progress | null
  /** Keeps you in view, with the way ahead pointing up. Otherwise the whole way is shown once. */
  follow: boolean
  /** You moved the map yourself. */
  onMoved: () => void
}

const CREDIT = 'Routes <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">FOSSGIS</a> <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Fix the map</a>'
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
/** Smaller bends would only make the map sway. */
const TURN_MAP_AT = 15

/** The part of the screen the words leave free. */
function clearArea() {
  const [top, bottom] = ['.walk-next', '.walk-bottom'].map((s) => document.querySelector(s)?.getBoundingClientRect().height ?? 0)
  return { top: (top ?? 0) + 40, bottom: (bottom ?? 0) + 64, left: 80, right: 80 }
}

export function WalkMap({ to, title, color, here, route, progress, follow, onMoved }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const [ready, setReady] = useState(false)
  /** Goes up when the phone is turned or a bar of the browser comes and goes. */
  const [resized, setResized] = useState(0)
  const [failed, setFailed] = useState(false)
  const start = useRef(here ?? to)
  const moved = useRef(onMoved)
  useEffect(() => { moved.current = onMoved }, [onMoved])

  useEffect(() => {
    if (!container.current) return
    let instance: MapLibreMap
    try {
      instance = new MapLibreMap({ container: container.current, center: start.current, zoom: 15, maxPitch: 65, attributionControl: { compact: true } })
    } catch {
      setFailed(true)
      return
    }
    instance.once('style.load', () => {
      const layout = { 'line-cap': 'round' as const, 'line-join': 'round' as const }
      instance.addSource('walk', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution: CREDIT, tolerance: 0 })
      const ahead = ['==', ['get', 'part'], 'ahead'] as never
      instance.addLayer({ id: 'walk-glow', type: 'line', source: 'walk', filter: ahead, layout, paint: { 'line-color': color, 'line-width': 20, 'line-blur': 16, 'line-opacity': 0.5 } })
      instance.addLayer({ id: 'walk-line', type: 'line', source: 'walk', layout, paint: { 'line-color': color, 'line-width': 6, 'line-opacity': ['case', ahead, 1, 0.25] } })
      setReady(true)
    })
    instance.on('resize', () => setResized((n) => n + 1))
    instance.on('movestart', (event) => { if (event.originalEvent) moved.current() })
    instance.setStyle(STYLE_URL, { transformStyle: (_previous, next) => nightStyle(next) })
    setMap(instance)
    return () => {
      instance.remove()
      setMap(null)
      setReady(false)
    }
  }, [color])

  useEffect(() => {
    if (!map) return
    const pin = document.createElement('div')
    pin.className = 'pin is-selected'
    pin.style.setProperty('--day', color)
    const [dot, label] = ['pin-dot', 'pin-label'].map((name) => {
      const part = document.createElement('span')
      part.className = name
      return part
    })
    if (!dot || !label) return
    label.textContent = title
    pin.append(dot, label)
    const marker = new Marker({ element: pin }).setLngLat(to).addTo(map)
    return () => { marker.remove() }
  }, [map, to, title, color])

  const you = useRef<Marker | null>(null)
  useEffect(() => {
    if (!map) return
    const element = document.createElement('div')
    element.className = 'walk-you'
    you.current = new Marker({ element })
    return () => {
      you.current?.remove()
      you.current = null
    }
  }, [map])
  useEffect(() => { if (map && here) you.current?.setLngLat(here).addTo(map) }, [map, here])

  useEffect(() => {
    if (!map || !ready) return
    const parts = route && progress ? splitAt(route, progress) : { behind: [], ahead: [] }
    void map.getSource<GeoJSONSource>('walk')?.setData({
      type: 'FeatureCollection',
      features: (['behind', 'ahead'] as const).flatMap((part): Feature[] => (parts[part].length < 2 ? [] : [
        { type: 'Feature', properties: { part }, geometry: { type: 'LineString', coordinates: parts[part].map((p) => [p.lng, p.lat]) } },
      ])),
    })
  }, [map, ready, route, progress])

  useEffect(() => {
    if (!map || !follow || !here) return
    const heading = route && progress && headingOn(route, progress)
    const swing = heading === null ? 0 : Math.abs(((heading - map.getBearing() + 540) % 360) - 180)
    const { top, bottom } = clearArea()
    const height = map.getContainer().clientHeight
    map.easeTo({
      center: here, zoom: Math.max(map.getZoom(), 16.5), pitch: 45,
      ...(heading !== null && swing > TURN_MAP_AT ? { bearing: heading } : {}),
      // Low on the screen, since what is ahead matters more.
      offset: [0, (top - bottom) / 2 + Math.max(0, height - top - bottom) * 0.25],
      duration: reducedMotion() ? 0 : 900,
    })
  }, [map, follow, here, route, progress, resized])

  // Once for each new way, so that your own zooming is left alone.
  useEffect(() => {
    if (!map || follow || !route) return
    const bounds = route.line.reduce((b, p) => b.extend(p), new LngLatBounds())
    map.fitBounds(bounds.extend(to), { padding: clearArea(), bearing: 0, pitch: 0, maxZoom: 17, duration: reducedMotion() ? 0 : 900 })
  }, [map, follow, route, to])

  return (
    <div className="trip-map walk-map">
      <div ref={container} className="map-canvas" role="region" aria-label="Map of the walk" />
      {failed && <p className="map-message" role="status">The map could not load. The directions still work.</p>}
    </div>
  )
}
