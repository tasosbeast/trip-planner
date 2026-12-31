import {
  closestCenter, DndContext, DragOverlay, MouseSensor, pointerWithin, TouchSensor, useSensor, useSensors,
  type CollisionDetection, type Over,
} from '@dnd-kit/core'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { createPortal } from 'react-dom'
import { TripBar } from '../trips/TripBar'
import { BookingDialogs, type OpenBooking } from '../bookings/BookingDialogs'
import { BookingList } from '../bookings/BookingList'
import { bookingsOnDay, newBooking, stayFrom } from '../bookings/bookingOps'
import type { BookingEditor } from '../bookings/editor'
import { dayColor } from '../../lib/dayColors'
import { hoursOfPlace } from '../../services/osmHours'
import { formatDay, today, tripDays } from '../../lib/dates'
import type { Coords, Meal, PlanItem, TravelMode, Trip } from '../../lib/types'
import { useTripWeather } from '../weather/useTripWeather'
import { WeatherCredit } from '../weather/Weather'
import { Dialog } from '../../ui/Dialog'
import { Toast } from '../../ui/Toast'
import { AddPlace } from './AddPlace'
import { DayLine, type DropData, type DropSpot, type Editing } from './DayLine'
import type { PlanEditor } from './editor'
import { itemsForDay } from './groupItems'
import { hasHours, hoursProblems, hoursToCheck } from './hoursCheck'
import { HoursForm } from './HoursForm'
import { HoursList } from './HoursList'
import { ItemForm } from './ItemForm'
import { MealFinder, type FoodChoice } from './MealFinder'
import { MEALS, missingMeals, type MissingMeal } from './meals'
import { DayPlanner } from './DayPlanner'
import { DayStrip } from './DayStrip'
import { firstSteps } from './firstSteps'
import { FirstStepsList } from './FirstStepsList'
import { goToDay } from './goToDay'
import { newItem, suggestMode, type Arrangement } from './planOps'
import { RouteChooser } from './RouteChooser'
import { earliestTimes, guesses, offeredTime, overlaps, tooSoon, type Earliest } from './timing'
import { StopMenu } from './StopMenu'
import { TripMap } from './TripMap'
import { useLegs, type Leg } from './useLegs'

/** From here on the days no longer fit on a screen or two. */
const LONG_TRIP = 5
/** As the database allows. */
const MOST_DAYS = 366

/** Where to open the plan. */
export type PlanStart = { day?: number | undefined; /** Look for a place for it at once. */ meal?: MissingMeal; view?: 'plan' | 'map'; /** Shown opened. */ stop?: string; booking?: string }

type Props = {
  trip: Trip
  start?: PlanStart | undefined
  /** For the other screens of a saved trip, with the day it is now. */
  bar?: { tripId: string; day: number | undefined }
  actions?: ReactNode
  editor?: PlanEditor
  bookingEditor?: BookingEditor
  /** Offline. Open forms stay open, so nothing typed is lost. */
  readOnly?: boolean
}

/** A stop under the pointer wins over the day around it. */
const stopsFirst: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  const stop = hits.find(({ id }) => String(id).startsWith('stop:'))
  return stop ? [stop] : hits.length ? hits : closestCenter(args)
}

function dropSpot(over: Over | null, pointerY: number): DropSpot | null {
  const data = over?.data.current as DropData | undefined
  if (!data) return null
  if (!data.stop) return { day: data.day, beforeId: null }
  // Measured on the stop itself: its list entry also holds the leg above it and any open details.
  const target = data.stop.button.current?.getBoundingClientRect()
  const isBelow = !!target && pointerY > target.top + target.height / 2
  return { day: data.day, beforeId: isBelow ? data.stop.nextId : data.stop.id }
}

function middle(places: { coords: Coords | null }[]): Coords | null {
  const points = places.flatMap((p) => (p.coords ? [p.coords] : []))
  if (points.length === 0) return null
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
  return { lat: mean(points.map((p) => p.lat)), lng: mean(points.map((p) => p.lng)) }
}

export function PlanScreen({ trip, start, bar, actions, editor, bookingEditor, readOnly = false }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(start?.stop ?? null)
  /** null is all days. Until you choose, the map shows the day you came for, or else the first with a place on it. */
  const [chosenDay, setFocusedDay] = useState<number | 'auto' | null>(start?.day ?? bar?.day ?? 'auto')
  const firstDay = trip.items.reduce<number | null>((first, i) => (i.coords && i.dayIndex !== null && (first === null || i.dayIndex < first) ? i.dayIndex : first), null)
  const focusedDay = chosenDay === 'auto' ? firstDay : chosenDay
  const [view, setView] = useState<'plan' | 'map'>(start?.view ?? 'plan')
  const [target, setTarget] = useState<number | null>(null)
  /** Where a stop is being added, in the plan itself. */
  const [adding, setAdding] = useState<{ day: number | null } | null>(null)
  const [placing, setPlacing] = useState(false)
  const [form, setForm] = useState<{ item: PlanItem; isNew: boolean } | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [drop, setDrop] = useState<DropSpot | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [removed, setRemoved] = useState<{ item: PlanItem; beforeId: string | null } | null>(null)
  /** The map shows either the whole way there and back, or only the destination. */
  // The days come first. A flight would zoom out until they are one dot.
  const [journey, setJourney] = useState(false)
  const [booking, setBooking] = useState<OpenBooking | null>(start?.booking ? { mode: 'view', id: start.booking } : null)
  const [planning, setPlanning] = useState(false)
  const [planned, setPlanned] = useState<{ before: Arrangement[]; count: number } | null>(null)
  const [addedDay, setAddedDay] = useState<{ at: number; kept: number } | null>(null)
  const [finding, setFinding] = useState<(MissingMeal & { day: number }) | null>(start?.meal && start.day !== undefined ? { ...start.meal, day: start.day } : null)
  const [skipped, setSkipped] = useState<{ day: number; meal: Meal } | null>(null)
  /** Shown at once, while it is being saved. */
  const [transfer, setTransfer] = useState<{ id: string; mode: TravelMode | null } | null>(null)
  const [transferFailed, setTransferFailed] = useState(false)
  const [comparing, setComparing] = useState<string | null>(null)
  const [hoursOf, setHoursOf] = useState<string | null>(null)
  const [checkingHours, setCheckingHours] = useState(false)
  const search = useRef<HTMLInputElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const pointerY = useRef(0)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // A short hold, so swiping still scrolls the list.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  )

  const { items } = trip
  const bookings = useMemo(
    () => (transfer ? trip.bookings.map((b) => (b.id === transfer.id ? { ...b, transferMode: transfer.mode } : b)) : trip.bookings),
    [trip.bookings, transfer],
  )
  const legs = useLegs(items, bookings, trip.startDate)
  const weather = useTripWeather(trip)
  const days = useMemo(() => tripDays(trip.startDate, trip.endDate), [trip.startDate, trip.endDate])
  const dayLabels = useMemo(
    () => days.map((d) => formatDay(d, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')),
    [days],
  )
  const problems = useMemo(() => hoursProblems(items, legs, days), [items, legs, days])
  const earliest = useMemo(
    () => new Map(days.flatMap((date, day) => [...earliestTimes(itemsForDay(items, day), legs.filter((l) => l.day === day), date)])),
    [items, legs, days],
  )
  // What cannot work says so instead of what only looks tight.
  const late = useMemo(
    () => new Map([...days.flatMap((date, day) => [...overlaps(itemsForDay(items, day), legs.filter((l) => l.day === day), date)]), ...tooSoon(items, earliest)]),
    [items, legs, days, earliest],
  )
  const guessed = useMemo(
    () => new Map(days.flatMap((date, day) => [...guesses(itemsForDay(items, day), legs.filter((l) => l.day === day), date)])),
    [items, legs, days],
  )
  const checks = hoursToCheck(items, days, today())
  const beginning = bar ? firstSteps(trip, today()) : null
  const latestItems = useRef(items)
  useEffect(() => { latestItems.current = items }, [items])
  const near = useMemo(
    () => middle([...items, ...bookings]) ?? bookings.find((b) => b.toCoords)?.toCoords ?? null,
    [items, bookings],
  )
  // Shortening the trip can remove the chosen day.
  const safeTarget = target !== null && target < days.length ? target : null

  const select = useCallback((id: string) => {
    // Choosing it again goes back to the overview.
    setSelectedId((now) => (now === id ? null : id))
    setJourney(false)
    const day = items.find((i) => i.id === id)?.dayIndex ?? null
    // Keep the overview unless a different day is in focus, which would hide the stop. An idea has no day of its own.
    setFocusedDay((current) => (current === null ? null : day ?? current))
  }, [items])

  /** Bookings are real, so they keep their dates while the days of the plan move. */
  function addDay(at: number) {
    if (!editor) return
    const date = days[at]
    editor.addDay(at)
    setAdding(null)
    const follow = (day: number | null) => (day !== null && day >= at ? day + 1 : day)
    setFocusedDay((day) => (day === 'auto' ? day : follow(day)))
    setTarget(follow)
    // What these would undo is counted in the days as they were.
    setRemoved(null)
    setPlanned(null)
    setSkipped(null)
    setAddedDay({ at, kept: at === 0 || !date ? 0 : bookings.filter((b) => b.endDate >= date).length })
  }

  function undoAddDay(at: number) {
    editor?.removeDay(at)
    setAdding(null)
    const follow = (day: number | null) => (day === null || day < at ? day : day === at ? null : day - 1)
    setFocusedDay((day) => (day === 'auto' ? day : follow(day)))
    setTarget(follow)
    setRemoved(null)
    setPlanned(null)
    setSkipped(null)
    setAddedDay(null)
  }

  // On the trip, the plan opens where you are in it. Only the first time, not at midnight.
  const [startDay] = useState(start ? start.day : bar?.day)
  const [wasAsked] = useState(!!start)
  useEffect(() => {
    if (startDay && panel.current) goToDay(panel.current, startDay, wasAsked)
  }, [startDay, wasAsked])

  // Once it is there. Changes are shown a moment after they are asked for.
  const dayCount = days.length
  useEffect(() => {
    if (addedDay && panel.current) goToDay(panel.current, addedDay.at)
  }, [addedDay, dayCount])

  const openBooking = useCallback((id: string) => setBooking({ mode: 'view', id }), [])

  function showDrop({ over }: { over: Over | null }) {
    const next = dropSpot(over, pointerY.current)
    setDrop((now) => (now?.day === next?.day && now?.beforeId === next?.beforeId ? now : next))
  }

  /** Fills in what OpenStreetMap knows about a new stop. It waits to be confirmed. */
  function fillHours(item: PlanItem, osmId: string | undefined) {
    if (!editor || !osmId || !hasHours(item)) return
    hoursOfPlace(osmId).then((found) => {
      // It may have been removed or filled in meanwhile.
      const now = latestItems.current.find((i) => i.id === item.id)
      if (!now || !found) return
      const patch = { ...(!now.hours && found.hours && { hours: found.hours }), ...(!now.link && found.website && { link: found.website }) }
      if (Object.keys(patch).length > 0) editor.update(item.id, patch)
    }).catch(() => { /* The stop then shows that its hours are not known. */ })
  }

  function add(item: PlanItem, osmId?: string) {
    if (!editor) return
    fillHours(item, osmId)
    const before = itemsForDay(items, item.dayIndex).findLast((i) => i.coords)
    const mode = item.dayIndex === null ? null : suggestMode(before?.coords ?? null, item.coords)
    editor.add({ ...item, travelMode: mode })
    setSelectedId(item.id)
    setJourney(false)
    setFocusedDay((current) => (current === null ? null : item.dayIndex ?? current))
  }

  /** The same for a place that is not on the day yet. beforeId is null for the end of the day. */
  function earliestFor(item: PlanItem, day: number | null, beforeId: string | null): Earliest | undefined {
    if (day === null) return undefined
    const stops = itemsForDay(items, day)
    const before = stops.slice(0, beforeId === null ? undefined : stops.findIndex((i) => i.id === beforeId)).filter((i) => i.id !== item.id)
    const last = before.findLast((i) => i.coords)
    const ways = legs.filter((l) => l.day === day && l.id !== item.id)
    const way: Leg[] = last?.coords && item.coords
      ? [{ id: item.id, day, date: days[day] ?? '', from: last.coords, to: item.coords, fromName: last.title, toName: item.title, mode: suggestMode(last.coords, item.coords), route: null }]
      : []
    return earliestTimes([...before, { ...item, time: null }], [...ways, ...way], days[day] ?? '').get(item.id)
  }

  /** The usual time for a meal, or later when you cannot be there by then. */
  function mealTime(meal: Meal, first: Earliest | undefined) {
    const usual = MEALS[meal].time
    if (!first) return usual
    const soonest = offeredTime(first)
    return soonest === null || soonest > usual ? soonest : usual
  }

  /** The nearest located stop around a meal, or where you sleep that night. */
  function aroundMeal({ day, beforeId }: { day: number; beforeId: string | null }) {
    const stops = itemsForDay(items, day)
    const at = beforeId === null ? stops.length : stops.findIndex((i) => i.id === beforeId)
    const place = stops.slice(0, at).findLast((i) => i.coords) ?? stops.slice(at).find((i) => i.coords)
      ?? bookingsOnDay(bookings, days[day] ?? '').find((b) => b.booking.coords)?.booking
    return place?.coords ? { title: place.title, coords: place.coords } : null
  }

  function placeMeal(save: (travelMode: PlanItem['travelMode'], time: string | null) => string, coords: Coords | null) {
    if (!editor || !finding) return
    const { day, beforeId, meal } = finding
    const stops = itemsForDay(items, day)
    const before = stops.slice(0, beforeId === null ? undefined : stops.findIndex((i) => i.id === beforeId)).findLast((i) => i.coords)
    const id = save(suggestMode(before?.coords ?? null, coords), mealTime(meal, earliestFor(newItem({ title: '', type: 'food', coords }), day, beforeId)))
    editor.move(id, day, beforeId)
    setSelectedId(id)
    setJourney(false)
    setFocusedDay((current) => (current === null ? null : day))
    setFinding(null)
  }

  const addMeal = ({ title, address, coords, osmId }: FoodChoice) => placeMeal((travelMode, time) => {
    const item = newItem({ title, address, coords, type: 'food', dayIndex: finding?.day ?? null, travelMode, time })
    editor?.add(item)
    fillHours(item, osmId)
    return item.id
  }, coords)

  const moveIdea = (id: string) => placeMeal((travelMode, time) => {
    editor?.update(id, { travelMode, time })
    return id
  }, items.find((i) => i.id === id)?.coords ?? null)

  function applyPlan(changes: Arrangement[], count: number) {
    if (!editor) return
    setAddedDay(null)
    setPlanned({ before: items.map(({ id, dayIndex, position, travelMode }) => ({ id, dayIndex, position, travelMode })), count })
    editor.arrange(changes)
    setPlanning(false)
    setSelectedId(null)
    setFocusedDay(null)
    setJourney(false)
  }

  function remove(id: string) {
    const item = items.find((i) => i.id === id)
    if (!editor || !item) return
    const day = itemsForDay(items, item.dayIndex)
    editor.remove(id)
    setSelectedId(null)
    setRemoved({ item, beforeId: day[day.indexOf(item) + 1]?.id ?? null })
  }

  function undoRemove() {
    if (!editor || !removed) return
    editor.add(removed.item)
    if (removed.beforeId) editor.move(removed.item.id, removed.item.dayIndex, removed.beforeId)
    setSelectedId(removed.item.id)
    setRemoved(null)
  }

  /** How you travel a leg is kept with the stop it leads to, or with the ticket. */
  function travelBy(leg: Leg, mode: TravelMode | null) {
    if (!leg.departure) return editor?.update(leg.id, { travelMode: mode })
    if (!bookingEditor) return
    const { id } = leg.departure.booking
    const change = { id, mode }
    setTransfer(change)
    setTransferFailed(false)
    bookingEditor.setTransfer(id, mode)
      .catch(() => setTransferFailed(true))
      // A later choice may already have taken its place.
      .finally(() => setTransfer((now) => (now === change ? null : now)))
  }

  const place = useCallback((coords: Coords) => {
    setPlacing(false)
    setForm({ item: newItem({ title: '', type: 'sight', coords, dayIndex: safeTarget }), isNew: true })
  }, [safeTarget])

  /** Without a night there is nothing to stay for. */
  const canStay = !!bookingEditor && days.length > 1
  const chooseNights = (stop: PlanItem) =>
    setBooking({ mode: 'edit', booking: stayFrom(stop, trip.startDate, trip.endDate), isNew: true, instead: stop.id })

  function addPlace(item: PlanItem, osmId?: string) {
    add(item, osmId)
    // Among the ideas it may be one of several to choose from.
    if (canStay && item.type === 'stay' && item.dayIndex !== null) chooseNights(item)
  }

  const startBooking = (kind: 'stay' | 'flight') => setBooking({ mode: 'edit', booking: newBooking(kind, trip.startDate, trip.endDate), isNew: true })

  const editing: Editing | undefined = editor && !readOnly ? {
    editor,
    days: dayLabels,
    drop,
    focusId,
    earliest,
    onEdit: (id) => {
      const item = items.find((i) => i.id === id)
      if (item) setForm({ item, isNew: false })
    },
    onHours: setHoursOf,
    onStay: canStay ? chooseNights : undefined,
    onCompare: setComparing,
    onTravelBy: travelBy,
    onRemove: remove,
    onFindMeal: (day, missing) => setFinding({ day, ...missing }),
    onSkipMeal: (day, meal) => {
      editor.skipMeal(day, meal, true)
      setSkipped({ day, meal })
    },
    onAddDay: days.length < MOST_DAYS ? addDay : undefined,
    onAddTo: (day) => {
      setTarget(day)
      setAdding({ day })
    },
    adding,
    adder: (title, onDone) => (
      <AddPlace
        within={title}
        days={dayLabels}
        items={items}
        target={adding?.day ?? null}
        onTarget={setTarget}
        near={near}
        onAdd={(item, osmId) => {
          addPlace(item, osmId)
          setFocusId(item.id)
        }}
        onDone={onDone}
      />
    ),
    onAdded: () => setAdding(null),
    onMoveTo: (id, day) => {
      editor.move(id, day, null)
      setFocusedDay((current) => (current === null ? null : day ?? current))
      setFocusId(id)
    },
  } : undefined
  const compared = legs.find((l) => l.id === comparing)
  const hoursItem = items.find((i) => i.id === hoursOf)
  const dragged = items.find((i) => i.id === dragId)

  return (
    <main className="plan-screen" data-view={view}>
      <TripBar current={view} tripId={bar?.tripId} day={bar?.day} onView={setView} />
      <DndContext
        sensors={sensors}
        collisionDetection={(args) => {
          pointerY.current = args.pointerCoordinates?.y ?? 0
          return stopsFirst(args)
        }}
        onDragStart={({ active }) => { setDragId(String(active.id)); setFocusId(null) }}
        // Move reports the pointer, over reports a new target. Either can come last.
        onDragMove={showDrop}
        onDragOver={showDrop}
        onDragCancel={() => { setDragId(null); setDrop(null) }}
        onDragEnd={(event) => {
          const spot = dropSpot(event.over, pointerY.current)
          if (dragId && spot) editor?.move(dragId, spot.day, spot.beforeId)
          setDragId(null)
          setDrop(null)
        }}
      >
        <div ref={panel} className="plan-panel">
          <header className="trip-header">
            {actions && <div className="trip-actions">{actions}</div>}
            <h1>{trip.name}</h1>
            <p>
              {formatDay(trip.startDate, { day: 'numeric', month: 'long' })} to{' '}
              {formatDay(trip.endDate, { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </header>

          {editing && (
            <AddPlace
              days={dayLabels}
              items={items}
              target={safeTarget}
              onTarget={setTarget}
              near={near}
              onAdd={addPlace}
              others={
                <StopMenu label="Add a stay, ticket or pin" sign={<Plus size={22} aria-hidden />} closes>
                  {bookingEditor && (['stay', 'flight'] as const).map((kind) => (
                    <button key={kind} type="button" onClick={() => startBooking(kind)}>
                      {kind === 'stay' ? 'Add a stay' : 'Add a ticket'}
                    </button>
                  ))}
                  <button type="button" onClick={() => { setPlacing(true); setJourney(false); setView('map') }}>Pin on the map</button>
                </StopMenu>
              }
              inputRef={search}
            />
          )}

          {editing && (items.length > 0 || checks.length > 0) && (
            <div className="plan-tools">
              {items.length > 0 && <button type="button" className="button quiet" onClick={() => setPlanning(true)}>Plan my days</button>}
              {checks.length > 0 && <button type="button" className="button quiet" onClick={() => setCheckingHours(true)}>Check opening hours ({checks.length})</button>}
            </div>
          )}

          {editing && bar && bookingEditor && beginning && (
            <FirstStepsList
              key={bar.tripId}
              tripId={bar.tripId}
              steps={beginning}
              onTravel={() => startBooking('flight')}
              onStay={() => startBooking('stay')}
              onPlaces={() => search.current?.focus()}
            />
          )}

          {days.length >= LONG_TRIP && <DayStrip dates={days} panel={panel} />}

          {days.map((date, index) => (
            <DayLine
              key={date}
              day={index}
              title={dayLabels[index] ?? date}
              date={date}
              problems={problems}
              tooSoon={editor && late}
              guesses={guessed}
              color={dayColor(index)}
              items={itemsForDay(items, index)}
              legs={legs.filter((l) => l.day === index)}
              weather={weather.get(date)}
              bookings={bookingsOnDay(bookings, date)}
              onOpenBooking={openBooking}
              meals={missingMeals({
                date, tripStart: trip.startDate, tripEnd: trip.endDate, items: itemsForDay(items, index), bookings,
                skipped: trip.skippedMeals.flatMap((m) => (m.dayIndex === index ? [m.meal] : [])),
              })}
              currency={trip.currency}
              focused={focusedDay === index}
              onFocus={() => {
                setFocusedDay(chosenDay === index ? null : index)
                setSelectedId(null)
                setTarget(index)
              }}
              selectedId={selectedId}
              onSelect={select}
              editing={editing}
            />
          ))}

          {editing?.onAddDay && (
            <button type="button" className="button quiet plan-button" onClick={() => addDay(days.length)}>Add a day</button>
          )}

          {/* Empty, these only say what could be added. */}
          {(editor || itemsForDay(items, null).length > 0) && (
            <DayLine
              day={null}
              title="Ideas"
              items={itemsForDay(items, null)}
              currency={trip.currency}
              selectedId={selectedId}
              onSelect={select}
              editing={editing}
            />
          )}
          {(editor || bookings.length > 0) && <BookingList trip={trip} onOpen={openBooking} />}
          {weather.size > 0 && <WeatherCredit />}
        </div>
        {/* Outside the panel, whose blur would otherwise offset it from the pointer. */}
        {createPortal(
          <DragOverlay dropAnimation={null}>{dragged && <div className="drag-chip">{dragged.title}</div>}</DragOverlay>,
          document.body,
        )}
      </DndContext>

      <TripMap
        trip={trip}
        legs={legs}
        focusedDay={focusedDay}
        selectedId={selectedId}
        onSelect={select}
        onOpenBooking={openBooking}
        onFocusDay={(day) => {
          setFocusedDay(day)
          setSelectedId(null)
          setJourney(false)
          if (day === null) return
          setTarget(day)
          // The list shows the same day.
          if (panel.current) goToDay(panel.current, day, false)
        }}
        journey={journey}
        onJourney={setJourney}
        visible={view === 'map'}
        onPlace={placing ? place : undefined}
      />
      {placing && (
        <div className="placing-hint" role="status">
          Click the map where it is
          <button type="button" className="link" onClick={() => setPlacing(false)}>Cancel</button>
        </div>
      )}

      {form && editor && (
        <Dialog label={form.isNew ? 'New stop' : 'Edit stop'} onClose={() => setForm(null)}>
          <ItemForm
            heading={form.isNew ? 'New stop' : 'Edit stop'}
            item={form.item}
            currency={trip.currency}
            near={near}
            earliest={form.isNew ? earliestFor(form.item, form.item.dayIndex, null) : earliest.get(form.item.id)}
            asksNights={canStay}
            onCancel={() => setForm(null)}
            onSave={(patch) => {
              if (form.isNew) add({ ...form.item, ...patch })
              else {
                const { item } = form
                const day = itemsForDay(items, item.dayIndex)
                const before = day.slice(0, day.findIndex((i) => i.id === item.id)).findLast((i) => i.coords)
                // Its first place on the map also gives it a way to get there.
                const isPlaced = !item.coords && patch.coords && !item.travelMode && item.dayIndex !== null
                editor.update(item.id, { ...patch, ...(isPlaced && { travelMode: suggestMode(before?.coords ?? null, patch.coords ?? null) }) })
              }
              setForm(null)
              if (canStay && patch.type === 'stay') chooseNights({ ...form.item, ...patch })
            }}
          />
        </Dialog>
      )}
      <BookingDialogs trip={trip} near={near} open={booking} onOpen={setBooking} onReplaced={(id) => { editor?.remove(id); setSelectedId(null) }} editor={bookingEditor} readOnly={readOnly} />
      {compared && editor && (
        <Dialog label="Ways to get there" onClose={() => setComparing(null)}>
          <RouteChooser
            leg={compared}
            onChoose={(mode) => { travelBy(compared, mode); setComparing(null) }}
            onClose={() => setComparing(null)}
          />
        </Dialog>
      )}
      {hoursItem && editor ? (
        <Dialog key={hoursItem.id} label="Opening hours" onClose={() => setHoursOf(null)}>
          <HoursForm
            item={hoursItem}
            dates={days}
            onCancel={() => setHoursOf(null)}
            onSave={(hours) => { editor.update(hoursItem.id, { hours }); setHoursOf(null) }}
          />
        </Dialog>
      ) : checkingHours && editor && (
        <Dialog label="Opening hours to check" onClose={() => setCheckingHours(false)}>
          <HoursList checks={checks} dayLabels={dayLabels} onOpen={setHoursOf} onClose={() => setCheckingHours(false)} />
        </Dialog>
      )}
      {planning && editor && (
        <Dialog label="Plan my days" onClose={() => setPlanning(false)}>
          <DayPlanner trip={trip} dayLabels={dayLabels} onApply={applyPlan} onClose={() => setPlanning(false)} />
        </Dialog>
      )}
      {planned && (
        <Toast seconds={20} onClose={() => setPlanned(null)}>
          {planned.count === 0 ? 'Your days are in a new order' : `${planned.count} ${planned.count === 1 ? 'stop' : 'stops'} placed on your days`}
          <button type="button" className="link" onClick={() => { editor?.arrange(planned.before); setPlanned(null) }}>Undo</button>
        </Toast>
      )}
      {addedDay && dayLabels[addedDay.at] && (
        <Toast key={addedDay.at} seconds={20} onClose={() => setAddedDay(null)}>
          <span>
            Added {dayLabels[addedDay.at]}.
            {addedDay.kept > 0 && ` ${addedDay.kept === 1 ? '1 booking keeps its dates' : `${addedDay.kept} bookings keep their dates`}, so check ${addedDay.kept === 1 ? 'it' : 'them'}.`}
          </span>
          {itemsForDay(items, addedDay.at).length === 0 && <button type="button" className="link" onClick={() => undoAddDay(addedDay.at)}>Undo</button>}
        </Toast>
      )}
      {finding && editor && (
        <Dialog label={`Find a place for ${finding.meal}`} onClose={() => setFinding(null)}>
          <MealFinder
            meal={finding.meal}
            dayTitle={dayLabels[finding.day] ?? ''}
            near={aroundMeal(finding)}
            ideas={itemsForDay(items, null).filter((i) => i.type === 'food')}
            time={mealTime(finding.meal, earliestFor(newItem({ title: '', type: 'food', coords: null }), finding.day, finding.beforeId))}
            onAdd={addMeal}
            onUseIdea={moveIdea}
            onClose={() => setFinding(null)}
          />
        </Dialog>
      )}
      {skipped && (
        <Toast key={`${skipped.day}${skipped.meal}`} onClose={() => setSkipped(null)}>
          No more reminders for {skipped.meal} on {dayLabels[skipped.day]}
          <button type="button" className="link" onClick={() => { editor?.skipMeal(skipped.day, skipped.meal, false); setSkipped(null) }}>Undo</button>
        </Toast>
      )}
      {transferFailed && <Toast onClose={() => setTransferFailed(false)}>How you get there was not saved. Try again.</Toast>}
      {removed && (
        <Toast onClose={() => setRemoved(null)}>
          Removed {removed.item.title}
          <button type="button" className="link" onClick={undoRemove}>Undo</button>
        </Toast>
      )}
    </main>
  )
}
