import { LngLatBounds, Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { FeatureCollection } from 'geojson'
import { useEffect, useRef, useState } from 'react'
import { dayColor } from '../../lib/dayColors'
import type { PlanItem, Trip } from '../../lib/types'
import { itemsForDay } from './groupItems'

setWorkerUrl(workerUrl)

const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'

type Props = {
  trip: Trip
  focusedDay: number | null
  selectedId: string | null
  onSelect: (id: string) => void
  /** On a phone the map starts hidden and must be measured again when shown. */
  visible: boolean
}

const located = (items: PlanItem[]) => items.flatMap((i) => (i.coords ? [{ ...i, coords: i.coords }] : []))

function dayLines(trip: Trip): FeatureCollection {
  const days = [...new Set(trip.items.flatMap((i) => (i.dayIndex === null ? [] : [i.dayIndex])))]
  return {
    type: 'FeatureCollection',
    features: days.flatMap((day) => {
      const coordinates = located(itemsForDay(trip.items, day)).map(({ coords }) => [coords.lng, coords.lat])
      return coordinates.length < 2
        ? []
        : [{ type: 'Feature' as const, properties: { day, color: dayColor(day) }, geometry: { type: 'LineString' as const, coordinates } }]
    }),
  }
}

export function TripMap({ trip, focusedDay, selectedId, onSelect, visible }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const focusedPin = useRef<string | null>(null)
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!container.current) return
    let instance: MapLibreMap
    try {
      instance = new MapLibreMap({ container: container.current, style: STYLE_URL, center: [0, 30], zoom: 1 })
    } catch {
      setFailed(true)
      return
    }
    instance.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    let loaded = false
    instance.on('load', () => {
      loaded = true
      if (instance.getLayer('water')) instance.setPaintProperty('water', 'fill-color', '#c3dbe4')
      const source = { type: 'geojson' as const, data: { type: 'FeatureCollection' as const, features: [] } }
      instance.addSource('days', source)
      const layout = { 'line-cap': 'round' as const, 'line-join': 'round' as const }
      instance.addLayer({ id: 'days-casing', type: 'line', source: 'days', layout, paint: { 'line-color': '#fff', 'line-width': 9 } })
      instance.addLayer({ id: 'days', type: 'line', source: 'days', layout, paint: { 'line-color': ['get', 'color'], 'line-width': 5 } })
      setFailed(false)
      setReady(true)
    })
    instance.on('error', () => {
      if (!loaded) setFailed(true)
    })
    setMap(instance)
    return () => {
      instance.remove()
      setMap(null)
      setReady(false)
    }
  }, [])

  useEffect(() => {
    if (!map || !ready) return
    void map.getSource<GeoJSONSource>('days')?.setData(dayLines(trip))
  }, [map, ready, trip])

  useEffect(() => {
    if (!map || !ready) return
    const opacity = focusedDay === null ? 1 : (['case', ['==', ['get', 'day'], focusedDay], 1, 0.2] as never)
    map.setPaintProperty('days', 'line-opacity', opacity)
    map.setPaintProperty('days-casing', 'line-opacity', opacity)
  }, [map, ready, focusedDay])

  useEffect(() => {
    if (!map) return
    const days = [...new Set(trip.items.map((i) => i.dayIndex))]
    const markers = days.flatMap((day) =>
      itemsForDay(trip.items, day).flatMap((item, index) => {
        if (!item.coords) return []
        const selected = item.id === selectedId
        const pin = document.createElement('button')
        pin.type = 'button'
        pin.className = 'pin'
        pin.classList.toggle('is-idea', day === null)
        pin.classList.toggle('is-numbered', day !== null && day === focusedDay)
        pin.classList.toggle('is-faded', focusedDay !== null && day !== focusedDay)
        pin.classList.toggle('is-selected', selected)
        if (day !== null) pin.style.setProperty('--day', dayColor(day))
        pin.setAttribute('aria-label', item.title)
        const dot = document.createElement('span')
        dot.className = 'pin-dot'
        dot.textContent = day === null ? '' : String(index + 1)
        pin.append(dot)
        if (selected) {
          const label = document.createElement('span')
          label.className = 'pin-label'
          label.textContent = item.title
          pin.append(label)
        }
        pin.addEventListener('click', () => onSelect(item.id))
        const marker = new Marker({ element: pin }).setLngLat(item.coords).addTo(map)
        // Pins are rebuilt on every change, so hand keyboard focus to the replacement.
        if (focusedPin.current === item.id) pin.focus({ preventScroll: true })
        return [{ id: item.id, pin, marker }]
      }),
    )
    return () => {
      focusedPin.current = markers.find(({ pin }) => pin === document.activeElement)?.id ?? null
      markers.forEach(({ marker }) => marker.remove())
    }
  }, [map, trip, focusedDay, selectedId, onSelect])

  useEffect(() => {
    if (!map) return
    map.resize()
    const shown = located(focusedDay === null ? trip.items : itemsForDay(trip.items, focusedDay))
    if (shown.length === 0) return
    const bounds = shown.reduce((b, i) => b.extend(i.coords), new LngLatBounds())
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    map.fitBounds(bounds, { padding: 64, maxZoom: 15, duration: still || !ready ? 0 : 700 })
  }, [map, ready, trip, focusedDay, visible])

  useEffect(() => {
    if (!map || !selectedId) return
    const coords = trip.items.find((i) => i.id === selectedId)?.coords
    if (coords && !map.getBounds().contains(coords)) map.easeTo({ center: coords })
  }, [map, trip, selectedId])

  return (
    <div className="trip-map">
      <div ref={container} className="map-canvas" role="region" aria-label="Trip map" />
      {failed && (
        <p className="map-message" role="status">
          The map could not load. Check your connection, then reload the page. Your plan still works.
        </p>
      )}
    </div>
  )
}
