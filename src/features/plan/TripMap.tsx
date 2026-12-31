import type { Feature, FeatureCollection } from 'geojson'
import { LngLatBounds, Map as MapLibreMap, Marker, NavigationControl, Popup, type GeoJSONSource } from 'maplibre-gl'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { BookingIcon } from '../bookings/BookingIcon'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, formatDay, tripDays } from '../../lib/dates'
import { dayColor } from '../../lib/dayColors'
import { distanceKm, flightArc, pointAlong } from '../../lib/geo'
import { KIND_LABELS, sortBookings } from '../bookings/bookingOps'
import { formatMinutes } from '../../lib/travelTime'
import type { BookingKind, Coords, PlanItem, TravelMode, Trip } from '../../lib/types'
import { HEIGHT, PIN, placeBadges, touch, type Box } from './badgeSpots'
import { CANNOT_DRAW, canDrawMap } from './canDrawMap'
import { itemsForDay } from './groupItems'
import { lanes, lineOf, MAX_LANES } from './lanes'
import { CLOSEST_ZOOM, numberRuns, pinGroups, zoomApart } from './pinGroups'
import { nightStyle, STYLE_URL } from './mapTheme'
import './mapWorker'
import { TRAVEL_LABELS, TravelIcon } from './travel'
import { legTime, type Leg } from './useLegs'

/** From this zoom on, the map leans over to show the buildings in 3D. */
const CLOSE_ZOOM = 14
const TILT = 45
/** Below this length on screen, a transport badge would cover its own stops. */
const MIN_BADGE_LEG_PX = 76
/** Below this length, the badge shows only its icon. */
const MIN_TIME_LEG_PX = 150
/** A pin without a number. */
const DOT = 16
/** How large an airport or a station is, in pixels. */
const END = 26
/** How far to the right of the road a line runs, and how far apart lines on the same road are. */
const [LANE_START, LANE_WIDTH] = [3, 5.5]
const laneOffset = (lane: number) => LANE_START + LANE_WIDTH * lane
/** An airport farther than this from the stop, or than this many times the way across the day, is left out of the view, where it would crowd the stops together. */
const [NEAR_TERMINAL_KM, NEAR_TERMINAL_TIMES] = [10, 3]
const PULSE_MS = 2600
/** Kept free around the name of the chosen stop, in pixels. */
const LABEL_GAP = 8
/** Names shown for a group before the rest are only counted. */
const MOST_NAMES = 8
const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }

type Props = {
  trip: Trip
  legs: Leg[]
  focusedDay: number | null
  /** null shows all days. */
  onFocusDay: (day: number | null) => void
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
/** An airport, station or port of your tickets. */
type EndPin = { id: string; bookingId: string; kind: BookingKind; title: string; coords: Coords; element: HTMLElement; away: boolean }
/** A stop or a stay as it stands on the map. */
type Shown = { id: string; title: string; coords: Coords; element: HTMLElement; color: string; faded: boolean; isStay: boolean; /** As in the list. null for ideas, stays and days that are not in focus. */ number: number | null }
/** Pins in one place, to choose from. */
type Choice = { pins: Shown[]; element: HTMLElement; close: () => void }
type JourneyPin = { id: string; kind: BookingKind; label: string; title: string; element: HTMLElement }
type Badge = { id: string; element: HTMLElement; mode: TravelMode; /** Of the lines to take, like M3 or 728. */ lines: string; time: string; about: string }

/** Rows of the list that have a pin. */
const POINTABLE = '[data-stop], [data-stay]'
const pointedId = (row: Element | null) => row?.getAttribute('data-stop') ?? row?.getAttribute('data-stay') ?? null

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

/** Where the tickets leave and arrive, each place once. One you use on the day in focus comes before others. */
function locatedEnds(journeys: ReturnType<typeof locatedJourneys>, date: string | null) {
  const ends = new Map<string, Omit<EndPin, 'element'>>()
  for (const { id, kind, title, from, to, arc, startDate, endDate } of journeys) {
    for (const [name, coords, on] of [[from, arc[0], startDate], [to, arc.at(-1), endDate]] as const) {
      if (!coords) continue
      const key = `end:${kind}:${coords.lat.toFixed(3)},${coords.lng.toFixed(3)}`
      const away = date !== null && (date < startDate || date > endDate)
      const known = ends.get(key)
      if (!known || (known.away && !away) || on === date) ends.set(key, { id: key, bookingId: id, kind, title: name || title, coords, away: away && (known?.away ?? true) })
    }
  }
  return [...ends.values()]
}

const toCoords = ([lng, lat]: [number, number]): Coords => ({ lng, lat })
const CREDIT = 'Routes <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">FOSSGIS</a> <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Fix the map</a> <a href="https://transitous.org/sources/" target="_blank" rel="noreferrer">Transitous</a>'

/** A small arrowhead that points along the line. */
function arrowImage() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 24
  const pen = canvas.getContext('2d')
  if (!pen) return null
  pen.lineCap = pen.lineJoin = 'round'
  for (const [color, width] of [['#080d24', 9], ['#ffffff', 4]] as const) {
    pen.strokeStyle = color
    pen.lineWidth = width
    pen.beginPath()
    pen.moveTo(9, 6)
    pen.lineTo(15, 12)
    pen.lineTo(9, 18)
    pen.stroke()
  }
  return pen.getImageData(0, 0, 24, 24)
}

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
  map.addLayer({ id: 'legs-glow', type: 'line', source: 'legs', layout, paint: { 'line-color': ['get', 'color'], 'line-width': 16, 'line-blur': 14, 'line-offset': ['get', 'offset'] } })
  map.addLayer({ id: 'legs-ride', type: 'line', source: 'legs', layout, filter: ['all', ['==', ['geometry-type'], 'LineString'], ['!=', ['get', 'mode'], 'walk']], paint: { 'line-color': ['get', 'color'], 'line-offset': ['get', 'offset'], 'line-width': 3.5 } })
  map.addLayer({ id: 'legs-walk', type: 'line', source: 'legs', layout, filter: ['==', ['get', 'mode'], 'walk'], paint: { 'line-color': ['get', 'color'], 'line-offset': ['get', 'offset'], 'line-width': 3.5, 'line-dasharray': [0.1, 2.2] } })
  const arrow = arrowImage()
  const arrowOffset = [
    'match', ['get', 'lane'],
    ...Array.from({ length: MAX_LANES }, (_, lane) => [lane, ['literal', [0, laneOffset(lane)]]]).flat(),
    ['literal', [0, 0]],
  ] as never
  if (arrow) {
    // The map style has an "arrow" of its own.
    map.addImage('way-arrow', arrow, { pixelRatio: 2 })
    map.addLayer({
      id: 'legs-arrow', type: 'symbol', source: 'legs', filter: ['==', ['geometry-type'], 'LineString'],
      layout: {
        'symbol-placement': 'line', 'symbol-spacing': 80, 'icon-image': 'way-arrow', 'icon-offset': arrowOffset,
        'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map',
      },
    })
  }
  // Where you get on and off, and smaller, the stops in between once they have room.
  map.addLayer({ id: 'legs-stops', type: 'circle', source: 'legs', minzoom: 11.5, filter: ['has', 'between'], paint: { 'circle-color': '#eef2ff', 'circle-radius': 3, 'circle-stroke-color': '#080d24', 'circle-stroke-width': 1.5 } })
  map.addLayer({ id: 'legs-stations', type: 'circle', source: 'legs', filter: ['all', ['==', ['geometry-type'], 'Point'], ['!', ['has', 'between']]], paint: { 'circle-color': '#080d24', 'circle-radius': 5, 'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': 3 } })
  map.addLayer({ id: 'pulse-glow', type: 'circle', source: 'pulse', paint: { 'circle-color': '#fff', 'circle-radius': 16, 'circle-blur': 1, 'circle-opacity': 0.7 } })
  map.addLayer({ id: 'pulse', type: 'circle', source: 'pulse', paint: { 'circle-color': '#fff', 'circle-radius': 4 } })
}

/** On wide screens the plan floats over the left of the map. This is where it ends, or null when it covers nothing. */
function planEdge() {
  const panel = document.querySelector('.plan-panel')?.getBoundingClientRect()
  return panel && window.matchMedia('(min-width: 48rem)').matches ? panel.right : null
}

function clearArea() {
  const edge = planEdge()
  const shows = document.querySelector('.map-shows')?.getBoundingClientRect()
  // On a phone the credits, which open at first, and the switch lie over the bottom.
  const isLow = window.innerHeight < 560
  return { top: Math.max(isLow ? 72 : 96, (shows?.bottom ?? 0) + 32), right: 72, bottom: edge === null && !isLow ? 184 : 96, left: edge === null ? 56 : edge + 72 }
}

/** Moves the name of the chosen stop, or the names in a group, aside where the plan or the edge of the map would cover it. It never leaves its pin. */
function placeLabel(area: HTMLElement) {
  for (const label of area.querySelectorAll<HTMLElement>('.pin-label, .pin-names')) {
    const pin = label.parentElement!.getBoundingClientRect()
    const width = label.offsetWidth
    if (width === 0) continue
    const map = area.getBoundingClientRect()
    const middle = pin.left + pin.width / 2
    const [left, right] = [(planEdge() ?? map.left) + LABEL_GAP, map.right - LABEL_GAP]
    // With too little room for all of it, the start of the name matters most.
    const wanted = Math.max(left - (middle - width / 2), Math.min(0, right - (middle + width / 2)))
    const most = Math.max(0, (width - pin.width) / 2)
    label.style.translate = `${Math.round(Math.min(Math.max(wanted, -most), most))}px`
    label.classList.toggle('is-below', pin.top - label.offsetHeight - 2 * LABEL_GAP < map.top)
  }
}

export function TripMap({ trip, legs, focusedDay, onFocusDay, selectedId, onSelect, onOpenBooking, journey, onJourney, visible, onPlace }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const focusedPin = useRef<string | null>(null)
  /** The stop chosen on the map itself, where you already look at it. */
  const picked = useRef<string | null>(null)
  const stopsShown = useRef<Shown[]>([])
  const staysShown = useRef<Shown[]>([])
  const endsShown = useRef<EndPin[]>([])
  const [choice, setChoice] = useState<Choice | null>(null)
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  /** Loading it again would not help. */
  const [cannotDraw, setCannotDraw] = useState(false)
  const [retrying, setRetrying] = useState(false)
  /** Goes up to build the map again, once there is a connection or when you ask. */
  const [attempt, setAttempt] = useState(0)
  const [badges, setBadges] = useState<Badge[]>([])
  const arrangeBadges = useRef<(() => void) | null>(null)
  /** Finds the places of the badges again, once the pins and their groups have theirs. */
  const moveBadges = useRef<(() => void) | null>(null)
  const pinBoxes = useRef<{ strong: Box[]; faded: Box[] }>({ strong: [], faded: [] })
  const badgeBoxes = useRef<Box[]>([])
  const nameGroups = useRef<(() => void) | null>(null)
  const groupOf = useRef<((id: string) => HTMLElement | null) | null>(null)
  const pointAt = useRef<(id: string | null) => void>(() => {})
  /** To come back to from all days. */
  const lastDay = useRef<number | null>(null)
  useEffect(() => { if (focusedDay !== null) lastDay.current = focusedDay }, [focusedDay])
  const [stayPins, setStayPins] = useState<StayPin[]>([])
  const [endPins, setEndPins] = useState<EndPin[]>([])
  const [journeyPins, setJourneyPins] = useState<JourneyPin[]>([])
  const journeys = useMemo(() => locatedJourneys(trip), [trip])
  /** The way to the chosen stop stands out. A first stop may have none. */
  const activeLeg = legs.find((l) => l.id === selectedId)?.id ?? null
  // Straight lines give the overview. Only the chosen way follows the roads.
  const drawn = useMemo(() => legs.map((leg) => (leg.id === activeLeg ? leg : { ...leg, route: null })), [legs, activeLeg])
  // The light along a day and the camera use the latest lines, without starting over for each new route.
  const latestLegs = useRef(drawn)
  useEffect(() => { latestLegs.current = drawn }, [drawn])
  // Changes only when places do, so editing a note does not move the map.
  const places = [...located(focusedDay === null ? trip.items : itemsForDay(trip.items, focusedDay)), ...locatedStays(trip, focusedDay).filter((s) => !s.away)].map(({ coords }) => coords)
  const across = focusedDay === null ? 0 : Math.max(0, ...places.flatMap((a, i) => places.slice(i + 1).map((b) => distanceKm(a, b))))
  const nearTerminal = across > 0 ? Math.min(NEAR_TERMINAL_KM, across * NEAR_TERMINAL_TIMES) : NEAR_TERMINAL_KM
  const nearby = places.map((coords) => [coords.lng, coords.lat])
    .concat(legs.flatMap(({ day, from, to, arrival, departure }) => (day === focusedDay && distanceKm(from, to) <= nearTerminal ? [arrival, departure].flatMap((t) => (t ? [[t.coords.lng, t.coords.lat]] : [])) : [])))
  const date = focusedDay === null ? null : addDays(trip.startDate, focusedDay)
  const dates = tripDays(trip.startDate, trip.endDate)
  const firstDay = Math.min(...trip.items.flatMap((i) => (i.coords && i.dayIndex !== null ? [i.dayIndex] : [])))
  const showWay = nearby.length === 0 || (focusedDay === null && journey)
  const area = JSON.stringify([
    ...nearby.sort(),
    ...journeys.filter((j) => showWay && (date === null || (date >= j.startDate && date <= j.endDate)))
      .flatMap((j) => j.arc.filter((_, i) => i % 8 === 0).map((p) => [p.lng, p.lat])),
  ])

  useEffect(() => {
    if (!container.current) return
    let instance: MapLibreMap
    try {
      instance = new MapLibreMap({ container: container.current, center: [0, 30], zoom: 1, maxPitch: 65 })
    } catch {
      setCannotDraw(!canDrawMap())
      setFailed(true)
      setRetrying(false)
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
      setRetrying(false)
    })
    instance.on('error', () => {
      incomplete = true
      if (loaded) return
      setFailed(true)
      setRetrying(false)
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
        if (target !== null && Math.abs(map.getPitch() - target) < 0.01) target = null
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
    // Only lines you see at full strength need to make room for each other.
    const lane = lanes(focusedDay === null ? drawn : [...drawn].sort((a, b) => Number(b.day === focusedDay) - Number(a.day === focusedDay)))
    void map.getSource<GeoJSONSource>('legs')?.setData({
      type: 'FeatureCollection',
      features: drawn.flatMap((leg): Feature[] => {
        const properties = { id: leg.id, day: leg.day, mode: leg.mode, color: dayColor(leg.day), lane: lane.get(leg.id) ?? 0, offset: laneOffset(lane.get(leg.id) ?? 0) }
        const parts = leg.route?.parts
        if (!parts) return [{ type: 'Feature', properties, geometry: { type: 'LineString', coordinates: lineOf(leg) } }]
        // The walks to, from and between the stops are dotted.
        const lines = parts.map((part, i) => [...(i === 0 ? [[leg.from.lng, leg.from.lat]] : []), ...part.line, ...(i === parts.length - 1 ? [[leg.to.lng, leg.to.lat]] : [])])
        return parts.flatMap((part, i): Feature[] => {
          const line = lines[i] ?? []
          const own = { ...properties, mode: part.mode, lane: 0, offset: 0 }
          const between = (part.calls ?? []).slice(1, -1).map(({ coords }) => [coords.lng, coords.lat])
          const ends = part.mode === 'walk' ? [] : [line[0], line.at(-1)].filter((p) => p !== undefined)
          return [
            ...(line.length > 1 ? [{ type: 'Feature' as const, properties: own, geometry: { type: 'LineString' as const, coordinates: line } }] : []),
            ...between.map((coordinates) => ({ type: 'Feature' as const, properties: { ...own, between: true }, geometry: { type: 'Point' as const, coordinates } })),
            ...ends.map((coordinates) => ({ type: 'Feature' as const, properties: own, geometry: { type: 'Point' as const, coordinates } })),
          ]
        })
      }),
    })
  }, [map, ready, drawn, focusedDay])

  useEffect(() => {
    if (!map || !ready) return
    const seen = activeLeg ? ['==', ['get', 'id'], activeLeg] : focusedDay === null ? true : ['==', ['get', 'day'], focusedDay]
    const opacity = (on: number, off: number) => ['case', seen, on, off] as never
    map.setPaintProperty('legs-ride', 'line-opacity', opacity(1, 0.2))
    map.setPaintProperty('legs-walk', 'line-opacity', opacity(1, 0.2))
    map.setPaintProperty('legs-glow', 'line-opacity', opacity(0.45, 0))
    if (map.getLayer('legs-arrow')) map.setPaintProperty('legs-arrow', 'icon-opacity', opacity(1, 0))
  }, [map, ready, focusedDay, activeLeg])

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
      const way = lineOf(leg.id === activeLeg ? leg : { ...leg, route: null }).map(toCoords)
      const spots = new Map<number, Coords>()
      const at = (t: number) => {
        const spot = spots.get(t) ?? pointAlong(way, t) ?? leg.to
        spots.set(t, spot)
        return spot
      }
      const marker = new Marker({ element }).setLngLat(at(0.5)).addTo(map)
      return [{ ...leg, mode: leg.mode, element, marker, at, t: 0.5, width: 0, shortWidth: 0 }]
    })
    // The chosen way keeps its place, and the others make room for it.
    const byWeight = [...placed].sort((a, b) => Number(b.id === activeLeg) - Number(a.id === activeLeg))
    const update = () => {
      const shown = byWeight.flatMap((badge) => {
        const { id, element, from, to, day } = badge
        const [start, end] = [map.project(from), map.project(to)]
        const length = start.dist(end)
        element.classList.toggle('is-quiet', activeLeg !== null && id !== activeLeg)
        element.hidden = focusedDay !== null && day !== focusedDay
        if (element.hidden) return []
        element.hidden = length < MIN_BADGE_LEG_PX && id !== activeLeg
        return element.hidden ? [] : [{ badge, isShort: length < MIN_TIME_LEG_PX }]
      })
      const found = placeBadges(shown.map(({ badge, isShort }) => ({
        width: isShort ? badge.shortWidth : badge.width, shortWidth: badge.shortWidth, at: (t: number) => map.project(badge.at(t)), must: badge.id === activeLeg,
      })), pinBoxes.current.strong, pinBoxes.current.faded)
      shown.forEach(({ badge, isShort }, i) => {
        const spot = found[i]
        badge.element.hidden = !spot
        if (!spot) return
        badge.element.classList.toggle('is-short', isShort || spot.short)
        if (spot.t !== badge.t) badge.marker.setLngLat(badge.at(spot.t))
        badge.t = spot.t
      })
      badgeBoxes.current = shown.flatMap(({ badge, isShort }, i) => {
        const spot = found[i]
        return spot ? [{ ...map.project(badge.at(spot.t)), width: isShort || spot.short ? badge.shortWidth : badge.width, height: HEIGHT }] : []
      })
      nameGroups.current?.()
    }
    arrangeBadges.current = () => {
      const measure = (short: boolean) => {
        for (const { element } of placed) {
          element.hidden = false
          element.classList.toggle('is-short', short)
        }
        return placed.map(({ element }) => element.offsetWidth)
      }
      const [widths, shortWidths] = [measure(false), measure(true)]
      placed.forEach((badge, i) => Object.assign(badge, { width: widths[i], shortWidth: shortWidths[i] }))
      update()
    }
    moveBadges.current = update
    setBadges(placed.map((leg) => {
      const { id, element, mode, day } = leg
      element.style.setProperty('--day', dayColor(day))
      const { minutes, label } = legTime(leg, mode)
      const lines = id === activeLeg ? (leg.route?.parts ?? []).flatMap((p) => p.name ?? []).join(', ') : ''
      return { id, element, mode, lines, time: formatMinutes(minutes), about: label }
    }))
    return () => {
      moveBadges.current = null
      arrangeBadges.current = null
      badgeBoxes.current = []
      setBadges([])
      placed.forEach(({ marker }) => marker.remove())
    }
  }, [map, legs, focusedDay, activeLeg])

  // How much room they need is known once they are drawn, in their own font.
  useLayoutEffect(() => {
    arrangeBadges.current?.()
    let current = true
    void document.fonts?.ready.then(() => { if (current) arrangeBadges.current?.() })
    return () => { current = false }
  }, [badges])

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
        const numbered = day !== null && (focusedDay === null || day === focusedDay)
        pin.classList.toggle('is-numbered', numbered)
        pin.classList.toggle('is-filled', numbered && focusedDay !== null)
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
        pin.addEventListener('click', () => {
          picked.current = item.id
          onSelect(item.id)
        })
        pin.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') pointAt.current(item.id) })
        pin.addEventListener('pointerleave', () => pointAt.current(null))
        const marker = new Marker({ element: pin }).setLngLat(item.coords).addTo(map)
        // Pins are rebuilt on every change, so hand keyboard focus to the replacement.
        if (focusedPin.current === item.id) pin.focus({ preventScroll: true })
        return [{ id: item.id, title: item.title, coords: item.coords, faded: focusedDay !== null && day !== focusedDay, color: day === null ? 'var(--ink)' : dayColor(day), number: numbered ? index + 1 : null, pin, marker }]
      }),
    )
    stopsShown.current = markers.map(({ pin, ...m }) => ({ ...m, element: pin, isStay: false }))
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
      element.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') pointAt.current(stay.id) })
      element.addEventListener('pointerleave', () => pointAt.current(null))
      return { ...stay, coords, element, marker: new Marker({ element }).setLngLat(coords).addTo(map) }
    })
    staysShown.current = placed.map((s) => ({ ...s, faded: s.away, color: 'var(--ink)', isStay: true, number: null }))
    setStayPins(placed.map(({ id, title, element, away }) => ({ id, title, element, away })))
    return () => {
      setStayPins([])
      placed.forEach(({ marker }) => marker.remove())
    }
  }, [map, trip, focusedDay])

  useEffect(() => {
    if (!map) return
    const placed = locatedEnds(journeys, date).map((end) => {
      const element = document.createElement('div')
      element.className = 'end-marker'
      element.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') pointAt.current(end.id) })
      element.addEventListener('pointerleave', () => pointAt.current(null))
      return { ...end, element, marker: new Marker({ element }).setLngLat(end.coords).addTo(map) }
    })
    endsShown.current = placed
    setEndPins(placed)
    return () => {
      endsShown.current = []
      setEndPins([])
      placed.forEach(({ marker }) => marker.remove())
    }
  }, [map, journeys, date])

  // Pins that cover each other become one with their number. This comes after the pins themselves are made.
  useEffect(() => {
    if (!map) return
    const pins = [...stopsShown.current, ...staysShown.current]
    const groups = new Map<string, { marker: Marker; button: HTMLButtonElement; members: Shown[]; center: Coords; width: number; /** Without words. */ short: number }>()
    let popup: Popup | null = null

    /** Lets you choose from a list where zooming in does not help. */
    function choose(members: Shown[], button: HTMLButtonElement, at: Coords) {
      popup?.remove()
      const element = document.createElement('div')
      const opened = new Popup({ closeButton: false, focusAfterOpen: false, offset: 20, maxWidth: '17rem', className: 'pin-choice' }).setLngLat(at).setDOMContent(element).addTo(map!)
      popup = opened
      // The list says the same as the names.
      button.classList.add('is-open')
      setChoice({ pins: members, element, close: () => { opened.remove(); button.focus({ preventScroll: true }) } })
      opened.on('close', () => {
        button.classList.remove('is-open')
        setChoice((now) => (now?.element === element ? null : now))
      })
    }

    function open(members: Shown[], button: HTMLButtonElement, byKeyboard: boolean) {
      const bounds = members.reduce((b, { coords }) => b.extend(coords), new LngLatBounds())
      const apart = zoomApart(members.map((m) => m.coords))
      const now = map!.getZoom()
      if (apart === null || now > CLOSEST_ZOOM - 0.5) return choose(members, button, bounds.getCenter())
      if (byKeyboard) {
        map!.once('moveend', () => members.find((m) => !m.element.hidden && !m.isStay)?.element.focus({ preventScroll: true }))
      }
      // All of them stay in view. Pins still close together then make a smaller group.
      const fit = map!.cameraForBounds(bounds, { padding: clearArea() })?.zoom ?? apart
      map!.easeTo({
        center: bounds.getCenter(), zoom: Math.min(Math.max(Math.min(apart, fit), now + 1), CLOSEST_ZOOM),
        // Where the plan does not cover the map.
        offset: [(clearArea().left - clearArea().right) / 2, 0], duration: reducedMotion() ? 0 : 700,
      })
    }

    /** Says in words what is here where that covers nothing else. */
    const name = () => {
      const alone = [...pins, ...endsShown.current].filter((p) => !p.element.hidden).map((p) => ({ ...map.project(p.coords), width: PIN, height: PIN }))
      const all = [...groups.values()].map((group) => ({ group, box: { ...map.project(group.center), width: PIN, height: PIN } }))
      for (const own of all) {
        const wide = { ...own.box, width: own.group.width }
        const others = [...alone, ...badgeBoxes.current, ...all.flatMap((other) => (other === own ? [] : [other.box]))]
        const fits = !own.group.members[0]!.faded && !others.some((other) => touch(wide, other, 4))
        own.group.button.classList.toggle('is-named', fits)
        if (fits) own.box = wide
      }
    }

    const update = () => {
      const { clientWidth, clientHeight } = map.getContainer()
      const spots = pins.map((pin) => ({ ...map.project(pin.coords), id: pin.id, pin }))
      const inView = spots.filter(({ x, y }) => x > -60 && y > -60 && x < clientWidth + 60 && y < clientHeight + 60)
      const found = [false, true].flatMap((faded) => pinGroups(inView.filter((s) => s.pin.faded === faded))).filter((g) => g.length > 1)
      const grouped = new Set(found.flat().map((s) => s.pin))
      for (const pin of pins) pin.element.hidden = grouped.has(pin)
      const keys = new Set<string>()
      for (const group of found) {
        const members = group.map((s) => s.pin)
        const key = members.map((m) => m.id).sort().join()
        keys.add(key)
        if (groups.has(key)) continue
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'pin-group'
        const colors = new Set(members.filter((m) => !m.isStay).map((m) => m.color))
        button.style.setProperty('--day', colors.size === 1 ? [...colors][0]! : 'var(--ink)')
        button.classList.toggle('is-faded', members[0]!.faded)
        const count = document.createElement('span')
        count.className = 'pin-count'
        const word = document.createElement('span')
        word.className = 'pin-places'
        const stops = members.filter((m) => !m.isStay)
        const stays = members.length - stops.length
        const numbers = colors.size === 1 && stops.every((m) => m.number !== null) ? numberRuns(stops.map((m) => m.number!)) : null
        if (numbers) {
          // The same numbers as in the list.
          word.textContent = stays > 1 ? ' + stays' : stays ? ' + stay' : ''
          count.append(numbers, word)
        } else {
          // A number would read as that of a stop, so without room for the words there are only the colours of the days.
          word.textContent = `${members.length} places`
          const dots = document.createElement('span')
          dots.className = 'pin-days'
          for (const color of [...(colors.size > 0 ? colors : ['var(--ink)'])].slice(0, 4)) {
            const dot = document.createElement('span')
            dot.style.background = color
            dots.append(dot)
          }
          count.append(dots, word)
        }
        const names = document.createElement('span')
        names.className = 'pin-names'
        const listed = members.length > MOST_NAMES ? members.slice(0, MOST_NAMES - 1) : members
        for (const text of [...listed.map((m) => (numbers && m.number ? `${m.number}  ${m.title}` : m.title)), ...(listed.length < members.length ? [`and ${members.length - listed.length} more`] : [])]) {
          const line = document.createElement('span')
          line.textContent = text
          names.append(line)
        }
        button.append(count, names)
        const selected = members.find((m) => m.id === selectedId)
        button.classList.toggle('is-selected', !!selected)
        if (selected) {
          const label = document.createElement('span')
          label.className = 'pin-label'
          label.textContent = selected.title
          button.append(label)
        }
        button.setAttribute('aria-label', `${numbers ? `${stops.length > 1 ? 'Stops' : 'Stop'} ${numbers}${word.textContent}` : `${members.length} places`} here: ${members.map((m) => m.title).join(', ')}`)
        const { lng, lat } = members.reduce((b, { coords }) => b.extend(coords), new LngLatBounds()).getCenter()
        const center = { lng, lat }
        button.addEventListener('click', (event) => {
          event.stopPropagation()
          open(members, button, event.detail === 0)
        })
        const marker = new Marker({ element: button }).setLngLat(center).addTo(map)
        const short = count.offsetWidth
        button.classList.add('is-named')
        groups.set(key, { button, members, center, marker, width: count.offsetWidth, short })
      }
      for (const [key, { marker }] of groups) {
        if (keys.has(key)) continue
        marker.remove()
        groups.delete(key)
      }
      const boxes = [
        ...pins.filter((p) => !p.element.hidden).map((p) => {
          const size = p.isStay || p.number !== null ? PIN : DOT
          return { faded: p.faded, box: { ...map.project(p.coords), width: size, height: size } }
        }),
        // With its numbers, but not yet in words, which only come where there is room left.
        ...[...groups.values()].map((g) => ({ faded: g.members[0]!.faded, box: { ...map.project(g.center), width: g.short, height: PIN } })),
      ]
      const ends: Box[] = []
      // A stop at the airport says enough. The end of the line is then under it.
      for (const { element, coords, away } of endsShown.current) {
        const box = { ...map.project(coords), width: END, height: END }
        element.hidden = boxes.some((b) => (away || !b.faded) && touch(b.box, box, 0)) || ends.some((e) => touch(e, box, 0))
        if (!element.hidden) ends.push(box)
      }
      const only = (faded: boolean) => boxes.filter((b) => b.faded === faded).map((b) => b.box)
      // A travel time matters more than all of the icon at its end.
      pinBoxes.current = { strong: only(false), faded: [...only(true), ...ends] }
      moveBadges.current?.()
      name()
      placeLabel(map.getContainer())
    }
    nameGroups.current = name
    groupOf.current = (id) => [...groups.values()].find((g) => g.members.some((m) => m.id === id))?.button ?? null
    update()
    map.on('move', update)
    // It may have been hidden, and then nothing was in view.
    map.on('resize', update)
    return () => {
      map.off('move', update)
      map.off('resize', update)
      nameGroups.current = null
      groupOf.current = null
      popup?.remove()
      setChoice(null)
      groups.forEach(({ marker }) => marker.remove())
    }
  }, [map, trip, focusedDay, selectedId, onSelect])

  // Pointing at a stop or a stay in the list shows it on the map, and the other way round.
  useEffect(() => {
    if (!map) return
    const panel = document.querySelector('.plan-panel')
    let clear = () => {}
    let now: string | null = null
    const point = (id: string | null) => {
      if (id === now) return
      now = id
      clear()
      clear = () => {}
      const place = [...stopsShown.current, ...staysShown.current, ...endsShown.current].find((s) => s.id === id)
      if (!id || !place) return
      const pin = place.element.hidden ? groupOf.current?.(id) : place.element
      // A stay is on every day you sleep there.
      const rows = [...(panel?.querySelectorAll(POINTABLE) ?? [])].filter((e) => pointedId(e) === id)
      const label = document.createElement('span')
      label.className = 'pin-label is-pointer'
      label.textContent = place.title
      pin?.append(label)
      pin?.classList.add('is-pointed')
      rows.forEach((row) => row.classList.add('is-pointed'))
      placeLabel(map.getContainer())
      clear = () => {
        label.remove()
        pin?.classList.remove('is-pointed')
        rows.forEach((row) => row.classList.remove('is-pointed'))
      }
    }
    pointAt.current = point
    const over = (event: Event) => {
      if (event instanceof PointerEvent && event.pointerType !== 'mouse') return
      point(pointedId((event.target as Element).closest(POINTABLE)))
    }
    const leave = () => point(null)
    panel?.addEventListener('pointerover', over)
    panel?.addEventListener('pointerleave', leave)
    return () => {
      panel?.removeEventListener('pointerover', over)
      panel?.removeEventListener('pointerleave', leave)
      pointAt.current = () => {}
      clear()
    }
  }, [map, trip, focusedDay, selectedId])

  const firstChoice = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (choice) firstChoice.current?.focus({ preventScroll: true }) }, [choice])

  useEffect(() => {
    if (!map) return
    map.resize()
    const leg = latestLegs.current.find((l) => l.id === activeLeg)
    if (leg) {
      const { clientWidth, clientHeight } = map.getContainer()
      const clear = clearArea()
      const [from, to] = [map.project(leg.from), map.project(leg.to)]
      const isSeen = ({ x, y }: { x: number; y: number }) => x >= clear.left - 48 && x <= clientWidth - 24 && y >= 48 && y <= clientHeight - 48
      if (picked.current === leg.id && isSeen(to)) return
      if (isSeen(from) && isSeen(to) && from.dist(to) >= MIN_BADGE_LEG_PX) return
      const bounds = lineOf(leg).reduce((b, point) => b.extend(point), new LngLatBounds())
      // Leaning over spreads out what is near, so it needs more room at the side.
      map.fitBounds(bounds, { padding: { ...clear, right: clear.right * 1.8 }, maxZoom: 16, pitch: focusedDay === null ? map.getPitch() : TILT, duration: reducedMotion() || !ready ? 0 : 900 })
      return
    }
    picked.current = null
    const points = JSON.parse(area) as [number, number][]
    if (points.length === 0) return
    const bounds = points.reduce((b, point) => b.extend(point), new LngLatBounds())
    const fit = { padding: clearArea(), maxZoom: 15 }
    const close = (map.cameraForBounds(bounds, fit)?.zoom ?? 0) >= CLOSE_ZOOM
    map.fitBounds(bounds, {
      ...fit,
      pitch: focusedDay !== null || close ? TILT : 0,
      duration: reducedMotion() || !ready ? 0 : 900,
    })
  }, [map, ready, area, focusedDay, visible, activeLeg])

  useEffect(() => {
    // A move already under way is bringing the changed places into view.
    if (!map || !selectedId || activeLeg || map.isMoving()) return
    const coords = trip.items.find((i) => i.id === selectedId)?.coords
    if (coords && !map.getBounds().contains(coords)) map.easeTo({ center: coords })
  }, [map, trip, selectedId, activeLeg])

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
      {badges.map(({ id, element, mode, time, about, lines }) =>
        createPortal(
          <span className="travel-badge" role="img" aria-label={`${TRAVEL_LABELS[mode]}${lines && ` ${lines}`}, ${about}`} title={`${TRAVEL_LABELS[mode]}, ${about}`}>
            <TravelIcon mode={mode} />
            {lines && <strong className="travel-lines">{lines}</strong>}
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
      {trip.items.some((i) => i.coords && i.dayIndex !== null) && (
        <div className="map-shows">
          <div className="journey-switch" role="group" aria-label="What the map shows">
            <button type="button" aria-pressed={focusedDay !== null} onClick={() => { if (focusedDay === null) onFocusDay(Math.min(lastDay.current ?? firstDay, dates.length - 1)) }}>One day</button>
            <button type="button" aria-pressed={focusedDay === null && !journey} onClick={() => onFocusDay(null)}>All days</button>
            {journeys.length > 0 && <button type="button" aria-pressed={focusedDay === null && journey} onClick={() => { onFocusDay(null); onJourney(true) }}>Whole journey</button>}
          </div>
          {focusedDay !== null && dates[focusedDay] && (
            <div className="day-switch" role="group" aria-label="Day on the map" style={{ '--day': dayColor(focusedDay) } as CSSProperties}>
              <button type="button" aria-label="Day before" disabled={focusedDay === 0} onClick={() => onFocusDay(focusedDay - 1)}><ChevronLeft size={18} aria-hidden /></button>
              <span role="status">{formatDay(dates[focusedDay], { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')}</span>
              <button type="button" aria-label="Day after" disabled={focusedDay === dates.length - 1} onClick={() => onFocusDay(focusedDay + 1)}><ChevronRight size={18} aria-hidden /></button>
            </div>
          )}
        </div>
      )}
      {endPins.map(({ id, bookingId, kind, title, element, away }) =>
        createPortal(
          <button type="button" className={`end-pin${away ? ' is-away' : ''}`} aria-label={`${KIND_LABELS[kind]}: ${title}`} onClick={() => onOpenBooking(bookingId)}>
            <BookingIcon kind={kind} />
          </button>,
          element,
          id,
        ),
      )}
      {stayPins.map(({ id, title, element, away }) =>
        createPortal(
          <button type="button" className={`stay-pin${away ? ' is-away' : ''}`} aria-label={`Stay: ${title}`} onClick={() => onOpenBooking(id)}>
            <BookingIcon kind="stay" />
          </button>,
          element,
          id,
        ),
      )}
      {choice && createPortal(
        <ul aria-label="Places here" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); choice.close() } }}>
          {choice.pins.map(({ id, title, isStay, color }, i) => (
            <li key={id} style={{ '--day': color } as CSSProperties}>
              <button
                ref={i === 0 ? firstChoice : undefined}
                type="button"
                aria-pressed={id === selectedId}
                onClick={() => {
                  choice.close()
                  if (isStay) onOpenBooking(id)
                  else if (id !== selectedId) {
                    picked.current = id
                    onSelect(id)
                  }
                }}
              >
                {isStay ? <BookingIcon kind="stay" /> : <span className="pin-dot" />}
                {title}
              </button>
            </li>
          ))}
        </ul>,
        choice.element,
      )}
      {failed && (
        <p className="map-message" role="status">
          {cannotDraw ? CANNOT_DRAW : navigator.onLine ? 'The map could not load.' : 'This part of the map is not saved on this device.'} Your plan still works.
          {navigator.onLine && !cannotDraw && (
            <button
              type="button"
              className="link"
              aria-disabled={retrying}
              onClick={() => {
                if (retrying) return
                setRetrying(true)
                setAttempt((n) => n + 1)
              }}
            >
              {retrying ? 'Loading the map…' : 'Load the map again'}
            </button>
          )}
        </p>
      )}
    </div>
  )
}
