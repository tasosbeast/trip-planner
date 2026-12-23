import type { FeatureCollection } from 'geojson'
import { LngLatBounds, Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BookingIcon } from '../bookings/BookingIcon'
import { addDays } from '../../lib/dates'
import { dayColor } from '../../lib/dayColors'
import { flightArc, pointAlong } from '../../lib/geo'
import { KIND_LABELS, sortBookings } from '../bookings/bookingOps'
import { formatMinutes } from '../../lib/travelTime'
import type { BookingKind, Coords, PlanItem, TravelMode, Trip } from '../../lib/types'
import { itemsForDay } from './groupItems'
import { nightStyle } from './mapTheme'
import { TRAVEL_LABELS, TravelIcon } from './travel'
import { legTime, type Leg } from './useLegs'

setWorkerUrl(workerUrl)

/** From this zoom on, the map leans over to show the buildings in 3D. */
const CLOSE_ZOOM = 14
const TILT = 45
const STYLE_URL = 'https://tiles.openfreemap.org/styles/dark'
/** Below this length on screen, a transport badge would cover its own stops. */
const MIN_BADGE_LEG_PX = 76
/** Below this length, the badge shows only its icon. */
const MIN_TIME_LEG_PX = 150
const PULSE_MS = 2600
const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }

type Props = {
  trip: Trip
  legs: Leg[]
  focusedDay: number | null
  selectedId: string | null
  onSelect: (id: string) => void
  onOpenBooking: (id: string) => void
  /** Show the whole way there and back instead of only the destination. */
  journey: boolean
  onJourney: (show: boolean) => void
  /** On a phone the map starts hidden and must be measured again when shown. */
  visible: boolean
  /** While set, the next click on the map reports where it was. */
  onPlace?: ((coords: Coords) => void) | undefined
}

type StayPin = { id: string; title: string; element: HTMLElement; away: boolean }
type JourneyPin = { id: string; kind: BookingKind; label: string; title: string; element: HTMLElement }
type Badge = { id: string; element: HTMLElement; mode: TravelMode; time: string; about: string }

const located = (items: PlanItem[]) => items.flatMap((i) => (i.coords ? [{ ...i, coords: i.coords }] : []))
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Stays with a place, and whether you are staying there on the day in focus. */
const locatedStays = (trip: Trip, focusedDay: number | null) => {
  const date = focusedDay === null ? null : addDays(trip.startDate, focusedDay)
  return trip.bookings.flatMap(({ id, kind, title, coords, startDate, endDate }) =>
    kind === 'stay' && coords ? [{ id, title, coords, away: date !== null && (date < startDate || date > endDate) }] : [])
}

/** Tickets with both ends placed. The way back is drawn over the way there, so one label serves both. */
const locatedJourneys = (trip: Trip) =>
  sortBookings(trip.bookings).flatMap(({ id, kind, title, from, to, fromCoords, toCoords, startDate, endDate }) =>
    fromCoords && toCoords ? [{ id, kind, title, from, to, startDate, endDate, arc: flightArc(fromCoords, toCoords) }] : [])

/** From pin to pin, along the roads where they are known. */
const lineOf = ({ from, to, route }: Leg): [number, number][] => [[from.lng, from.lat], ...(route?.line ?? []), [to.lng, to.lat]]
const toCoords = ([lng, lat]: [number, number]): Coords => ({ lng, lat })
const CREDIT = 'Routes <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">FOSSGIS</a> <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Fix the map</a>'

function addDayLayers(map: MapLibreMap) {
  // Keeps every bend, which the map would otherwise straighten when zoomed out.
  map.addSource('legs', { type: 'geojson', data: EMPTY, attribution: CREDIT, tolerance: 0 })
  map.addSource('pulse', { type: 'geojson', data: EMPTY })
  const layout = { 'line-cap': 'round' as const, 'line-join': 'round' as const }
  map.addSource('journeys', { type: 'geojson', data: EMPTY })
  const strong = (on: number, off: number) => ['case', ['get', 'active'], on, off] as never
  map.addLayer({ id: 'journeys-glow', type: 'line', source: 'journeys', layout, paint: { 'line-color': '#eef2ff', 'line-width': 12, 'line-blur': 12, 'line-opacity': strong(0.35, 0) } })
  map.addLayer({ id: 'journeys', type: 'line', source: 'journeys', layout, paint: { 'line-color': '#eef2ff', 'line-width': 2.5, 'line-opacity': strong(1, 0.2) } })
  map.addLayer({ id: 'journey-ends', type: 'circle', source: 'journeys', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': '#080d24', 'circle-radius': 4.5, 'circle-stroke-color': '#eef2ff', 'circle-stroke-width': 2.5, 'circle-stroke-opacity': strong(1, 0.2), 'circle-opacity': strong(1, 0.2) } })
  map.addLayer({ id: 'legs-glow', type: 'line', source: 'legs', layout, paint: { 'line-color': ['get', 'color'], 'line-width': 16, 'line-blur': 14 } })
  map.addLayer({ id: 'legs-ride', type: 'line', source: 'legs', layout, filter: ['!=', ['get', 'mode'], 'walk'], paint: { 'line-color': ['get', 'color'], 'line-width': 3.5 } })
  map.addLayer({ id: 'legs-walk', type: 'line', source: 'legs', layout, filter: ['==', ['get', 'mode'], 'walk'], paint: { 'line-color': ['get', 'color'], 'line-width': 3.5, 'line-dasharray': [0.1, 2.2] } })
  map.addLayer({ id: 'pulse-glow', type: 'circle', source: 'pulse', paint: { 'circle-color': '#fff', 'circle-radius': 16, 'circle-blur': 1, 'circle-opacity': 0.7 } })
  map.addLayer({ id: 'pulse', type: 'circle', source: 'pulse', paint: { 'circle-color': '#fff', 'circle-radius': 4 } })
}

export function TripMap({ trip, legs, focusedDay, selectedId, onSelect, onOpenBooking, journey, onJourney, visible, onPlace }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const focusedPin = useRef<string | null>(null)
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  /** Goes up to build the map again once there is a connection. */
  const [attempt, setAttempt] = useState(0)
  const [badges, setBadges] = useState<Badge[]>([])
  const [stayPins, setStayPins] = useState<StayPin[]>([])
  const [journeyPins, setJourneyPins] = useState<JourneyPin[]>([])
  const journeys = useMemo(() => locatedJourneys(trip), [trip])
  // The light along a day uses the roads known when it sets off, without starting over for each new one.
  const latestLegs = useRef(legs)
  useEffect(() => { latestLegs.current = legs }, [legs])
  // Changes only when places do, so editing a note does not move the map.
  const nearby = [...located(focusedDay === null ? trip.items : itemsForDay(trip.items, focusedDay)), ...locatedStays(trip, focusedDay).filter((s) => !s.away)]
    .map(({ coords }) => [coords.lng, coords.lat])
    // The way from and to the airport is part of its day, but would make the whole trip look small.
    .concat(legs.flatMap(({ day, arrival, departure }) => (day === focusedDay ? [arrival, departure].flatMap((t) => (t ? [[t.coords.lng, t.coords.lat]] : [])) : [])))
  const date = focusedDay === null ? null : addDays(trip.startDate, focusedDay)
  const hasNearby = nearby.length > 0
  const showWay = nearby.length === 0 || (focusedDay === null && journey)
  const area = JSON.stringify([
    ...nearby.sort(),
    ...journeys.filter((j) => showWay && (date === null || (date >= j.startDate && date <= j.endDate)))
      .flatMap((j) => j.arc.filter((_, i) => i % 8 === 0).map((p) => [p.lng, p.lat])),
  ]  )

  useEffect(() => {
    if (!container.current) return
    let instance: MapLibreMap
    try {
      instance = new MapLibreMap({ container: container.current, center: [0, 30], zoom: 1, maxPitch: 65 })
    } catch {
      setFailed(true)
      return
    }
    instance.addControl(new NavigationControl({ visualizePitch: true }), 'top-right')
    let loaded = false
    let incomplete = false
    const retry = () => {
      if (!incomplete) return
      setFailed(false)
      setAttempt((n) => n + 1)
    }
    window.addEventListener('online', retry)
    // Fires before the tiles arrive, so the day lines do not wait for a slow map service.
    instance.once('style.load', () => {
      addDayLayers(instance)
      setReady(true)
    })
    instance.on('load', () => {
      loaded = true
      setFailed(false)
    })
    instance.on('error', () => {
      incomplete = true
      if (!loaded) setFailed(true)
    })
    instance.setStyle(STYLE_URL, { transformStyle: (_previous, next) => nightStyle(next) })
    setMap(instance)
    return () => {
      window.removeEventListener('online', retry)
      instance.remove()
      setMap(null)
      setReady(false)
    }
  }, [attempt])

  // Leans over when you zoom in close and lies flat again when you zoom out. A tilt you set yourself is kept.
  useEffect(() => {
    if (!map) return
    let close = map.getZoom() >= CLOSE_ZOOM
    let tilted = false
    let target: number | null = null
    const moved = map.on('moveend', (event) => {
      if ('tilting' in event) {
        // Scrolling on in the middle of a tilt interrupts it, and the next move finishes it.
        if (target !== null && Math.abs(map.getPitch() - target) < 1) target = null
        return
      }
      const now = map.getZoom() >= CLOSE_ZOOM
      if (!event.originalEvent) {
        close = now
        tilted = false
        target = null
        return
      }
      if (now && !close && map.getPitch() < 10) {
        tilted = true
        target = TILT
      } else if (!now && close && tilted) {
        tilted = false
        target = 0
      }
      close = now
      if (target !== null) map.easeTo({ pitch: target, duration: 600 }, { tilting: true })
    })
    return () => moved.unsubscribe()
  }, [map])

  useEffect(() => {
    if (!map || !ready) return
    void map.getSource<GeoJSONSource>('legs')?.setData({
      type: 'FeatureCollection',
      features: legs.map((leg) => ({
        type: 'Feature',
        properties: { day: leg.day, mode: leg.mode, color: dayColor(leg.day) },
        geometry: { type: 'LineString', coordinates: lineOf(leg) },
      })),
    })
  }, [map, ready, legs])

  useEffect(() => {
    if (!map || !ready) return
    const opacity = (on: number, off: number) =>
      focusedDay === null ? on : (['case', ['==', ['get', 'day'], focusedDay], on, off] as never)
    map.setPaintProperty('legs-ride', 'line-opacity', opacity(1, 0.2))
    map.setPaintProperty('legs-walk', 'line-opacity', opacity(1, 0.2))
    map.setPaintProperty('legs-glow', 'line-opacity', opacity(0.45, 0))
  }, [map, ready, focusedDay])

  // Focusing a day sends one light along its route, to show the order and direction.
  useEffect(() => {
    if (!map || !ready || focusedDay === null || reducedMotion()) return
    const source = map.getSource<GeoJSONSource>('pulse')
    if (!source || !latestLegs.current.some((l) => l.day === focusedDay)) return
    let route: Coords[] | null = null
    const start = performance.now() + 900
    let frame = requestAnimationFrame(function step(now) {
      const t = (now - start) / PULSE_MS
      if (t >= 0) route ??= latestLegs.current.filter((l) => l.day === focusedDay).flatMap((l) => lineOf(l).map(toCoords))
      const at = route && t <= 1 ? pointAlong(route, t) : null
      void source.setData(at ? { type: 'Point', coordinates: [at.lng, at.lat] } : EMPTY)
      if (t <= 1) frame = requestAnimationFrame(step)
    })
    return () => {
      cancelAnimationFrame(frame)
      if (map.getStyle()) void source.setData(EMPTY)
    }
  }, [map, ready, trip, focusedDay])

  useEffect(() => {
    if (!map) return
    const placed = legs.flatMap((leg) => {
      if (!leg.mode) return []
      const element = document.createElement('div')
      const middle = pointAlong(lineOf(leg).map(toCoords), 0.5) ?? leg.to
      const marker = new Marker({ element }).setLngLat(middle).addTo(map)
      return [{ ...leg, mode: leg.mode, element, marker }]
    })
    const update = () => {
      for (const { element, from, to, day } of placed) {
        const length = map.project(from).dist(map.project(to))
        element.classList.toggle('is-short', length < MIN_TIME_LEG_PX)
        element.hidden = length < MIN_BADGE_LEG_PX || (focusedDay !== null && day !== focusedDay)
      }
    }
    update()
    map.on('move', update)
    setBadges(placed.map((leg) => {
      const { id, element, mode, day } = leg
      element.style.setProperty('--day', dayColor(day))
      const { minutes, label } = legTime(leg, mode)
      return { id, element, mode, time: formatMinutes(minutes), about: label }
    }))
    return () => {
      map.off('move', update)
      setBadges([])
      placed.forEach(({ marker }) => marker.remove())
    }
  }, [map, legs, focusedDay])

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
        const numbered = day !== null && day === focusedDay
        pin.classList.toggle('is-numbered', numbered)
        pin.classList.toggle('is-faded', focusedDay !== null && day !== focusedDay)
        pin.classList.toggle('is-selected', selected)
        if (day !== null) pin.style.setProperty('--day', dayColor(day))
        pin.setAttribute('aria-label', numbered ? `${item.title}, stop ${index + 1}` : item.title)
        const dot = document.createElement('span')
        dot.className = 'pin-dot'
        dot.textContent = numbered ? String(index + 1) : ''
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
    if (!map || !ready) return
    void map.getSource<GeoJSONSource>('journeys')?.setData({
      type: 'FeatureCollection',
      features: journeys.flatMap(({ arc, startDate, endDate }) => {
        const properties = { active: date === null || (date >= startDate && date <= endDate) }
        const line = arc.map((p) => [p.lng, p.lat])
        return [
          { type: 'Feature' as const, properties, geometry: { type: 'LineString' as const, coordinates: line } },
          ...[line[0], line.at(-1)].flatMap((end) => (end ? [{ type: 'Feature' as const, properties, geometry: { type: 'Point' as const, coordinates: end } }] : [])),
        ]
      }),
    })
  }, [map, ready, journeys, date])

  useEffect(() => {
    if (!map) return
    const placed = journeys.flatMap(({ id, kind, title, from, to, arc, startDate, endDate }) => {
      const [first, middle, last] = [arc[0], arc[Math.floor(arc.length / 2)], arc.at(-1)]
      if (!first || !middle || !last || (date !== null && (date < startDate || date > endDate))) return []
      const element = document.createElement('div')
      element.className = 'journey-marker'
      const label = `${title}${from && to ? `, ${from} to ${to}` : ''}`
      return [{ id, kind, title, label, element, first, middle, last, marker: new Marker({ element }).setLngLat(middle).addTo(map) }]
    })
    const update = () => {
      const shown: { x: number; y: number }[] = []
      for (const { element, first, middle, last } of placed) {
        const at = map.project(middle)
        // A return flight has the same middle, where the first label already stands.
        const covered = shown.some((p) => Math.abs(p.x - at.x) < 90 && Math.abs(p.y - at.y) < 30)
        element.hidden = covered || map.project(first).dist(map.project(last)) < MIN_TIME_LEG_PX
        if (!element.hidden) shown.push(at)
      }
    }
    update()
    map.on('move', update)
    setJourneyPins(placed.map(({ id, kind, title, label, element }) => ({ id, kind, title, label, element })))
    return () => {
      map.off('move', update)
      setJourneyPins([])
      placed.forEach(({ marker }) => marker.remove())
    }
  }, [map, journeys, date])

  useEffect(() => {
    if (!map) return
    const placed = locatedStays(trip, focusedDay).map(({ coords, ...stay }) => {
      const element = document.createElement('div')
      element.className = 'stay-marker'
      return { ...stay, element, marker: new Marker({ element }).setLngLat(coords).addTo(map) }
    })
    setStayPins(placed.map(({ id, title, element, away }) => ({ id, title, element, away })))
    return () => {
      setStayPins([])
      placed.forEach(({ marker }) => marker.remove())
    }
  }, [map, trip, focusedDay])

  useEffect(() => {
    if (!map) return
    map.resize()
    const points = JSON.parse(area) as [number, number][]
    if (points.length === 0) return
    const bounds = points.reduce((b, point) => b.extend(point), new LngLatBounds())
    // On wide screens the plan floats over the left of the map.
    const panel = document.querySelector('.plan-panel')?.getBoundingClientRect()
    const wide = window.matchMedia('(min-width: 48rem)').matches
    const fit = { padding: { top: 96, right: 72, bottom: 96, left: wide && panel ? panel.right + 72 : 56 }, maxZoom: 15 }
    const close = (map.cameraForBounds(bounds, fit)?.zoom ?? 0) >= CLOSE_ZOOM
    map.fitBounds(bounds, {
      ...fit,
      pitch: focusedDay !== null || close ? TILT : 0,
      duration: reducedMotion() || !ready ? 0 : 900,
    })
  }, [map, ready, area, focusedDay, visible])

  useEffect(() => {
    // A move already under way is bringing the changed places into view.
    if (!map || !selectedId || map.isMoving()) return
    const coords = trip.items.find((i) => i.id === selectedId)?.coords
    if (coords && !map.getBounds().contains(coords)) map.easeTo({ center: coords })
  }, [map, trip, selectedId])

  useEffect(() => {
    if (!map || !onPlace) return
    const canvas = map.getCanvas()
    canvas.style.cursor = 'crosshair'
    const click = map.on('click', ({ lngLat }) => {
      const { lat, lng } = lngLat.wrap()
      onPlace({ lat, lng })
    })
    return () => {
      canvas.style.cursor = ''
      click.unsubscribe()
    }
  }, [map, onPlace])

  return (
    <div className="trip-map">
      <div ref={container} className="map-canvas" role="region" aria-label="Trip map" />
      {badges.map(({ id, element, mode, time, about }) =>
        createPortal(
          <span className="travel-badge" role="img" aria-label={`${TRAVEL_LABELS[mode]}, ${about}`} title={`${TRAVEL_LABELS[mode]}, ${about}`}>
            <TravelIcon mode={mode} />
            <span className="travel-time">{time}</span>
          </span>,
          element,
          id,
        ),
      )}
      {journeyPins.map(({ id, kind, title, label, element }) =>
        createPortal(
          <button type="button" className="journey-pin" aria-label={`${KIND_LABELS[kind]}: ${label}`} title={label} onClick={() => onOpenBooking(id)}>
            <BookingIcon kind={kind} />
            <span>{title}</span>
          </button>,
          element,
          id,
        ),
      )}
      {journeys.length > 0 && hasNearby && focusedDay === null && (
        <div className="journey-switch" role="group" aria-label="Map area">
          <button type="button" aria-pressed={journey} onClick={() => onJourney(true)}>Whole journey</button>
          <button type="button" aria-pressed={!journey} onClick={() => onJourney(false)}>Destination</button>
        </div>
      )}
      {stayPins.map(({ id, title, element, away }) =>
        createPortal(
          <button type="button" className={`stay-pin${away ? ' is-away' : ''}`} aria-label={`Stay: ${title}`} title={title} onClick={() => onOpenBooking(id)}>
            <BookingIcon kind="stay" />
          </button>,
          element,
          id,
        ),
      )}
      {failed && (
        <p className="map-message" role="status">
          {navigator.onLine ? 'The map could not load. Try reloading the page.' : 'This part of the map is not saved on this device.'} Your plan still works.
        </p>
      )}
    </div>
  )
}
