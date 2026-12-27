import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { Booking, PlanItem, SkippedMeal } from '../../lib/types'
import { storedFile } from '../bookings/bookingOps'
import type { BookingEditor } from '../bookings/editor'
import type { PlanEditor } from './editor'
import { forgetDraft, keepDraft, readDraft } from './exampleDraft'
import { addItem, arrangeItems, moveItem, removeItem, shiftDates, shiftDays, updateItem, type DayChange } from './planOps'
import { CalendarScreen } from '../calendar/CalendarScreen'
import { PlanScreen, type PlanStart } from './PlanScreen'
import { sampleTrip } from './sampleTrip'

/** A trip to play with. Changes stay in this browser tab until you leave the example. */
export function ExampleScreen() {
  const [first] = useState(() => readDraft() ?? sampleTrip)
  const [items, setItems] = useState<PlanItem[]>(first.items)
  const [bookings, setBookings] = useState<Booking[]>(first.bookings)
  const [skippedMeals, setSkippedMeals] = useState<SkippedMeal[]>(first.skippedMeals)
  const [dates, setDates] = useState({ startDate: first.startDate, endDate: first.endDate })
  const trip = useMemo(() => ({ ...sampleTrip, ...dates, items, bookings, skippedMeals }), [dates, items, bookings, skippedMeals])
  useEffect(() => {
    if (items !== first.items || bookings !== first.bookings || skippedMeals !== first.skippedMeals || dates.endDate !== first.endDate || dates.startDate !== first.startDate) keepDraft(trip)
  }, [first, trip, items, bookings, skippedMeals, dates])
  /** Where the plan opens, or null while the calendar is shown. */
  const [start, setStart] = useState<PlanStart | null>({})
  const editor = useMemo<PlanEditor>(() => {
    const changeDays = (change: DayChange) => {
      setDates((now) => shiftDates(now, change))
      setItems((now) => shiftDays(now, change))
      setSkippedMeals((now) => shiftDays(now, change))
    }
    return {
      addDay: (at) => changeDays({ at, by: 1 }),
      removeDay: (at) => changeDays({ at, by: -1 }),
      add: (item) => setItems((now) => addItem(now, item)),
      update: (id, patch) => setItems((now) => updateItem(now, id, patch)),
      remove: (id) => setItems((now) => removeItem(now, id)),
      move: (id, day, beforeId) => setItems((now) => moveItem(now, id, day, beforeId)),
      arrange: (places) => setItems((now) => arrangeItems(now, places)),
      skipMeal: (dayIndex, meal, skipped) => setSkippedMeals((now) => {
        const others = now.filter((m) => m.dayIndex !== dayIndex || m.meal !== meal)
        return skipped ? [...others, { dayIndex, meal }] : others
      }),
    }
  }, [])
  const bookingEditor = useMemo<BookingEditor>(() => ({
    save: (booking, _isNew, { add, remove }) => {
      // Here a file's path is its address in this browser tab.
      const added = add.map((file) => {
        const { id, name, size } = storedFile('example', file)
        return { id, name, size, path: URL.createObjectURL(file) }
      })
      const saved = { ...booking, files: [...booking.files.filter((f) => !remove.includes(f)), ...added] }
      setBookings((now) => [...now.filter((b) => b.id !== booking.id), saved])
      return Promise.resolve([])
    },
    setTransfer: (id, transferMode) => {
      setBookings((now) => now.map((b) => (b.id === id ? { ...b, transferMode } : b)))
      return Promise.resolve()
    },
    remove: (booking) => {
      setBookings((now) => now.filter((b) => b.id !== booking.id))
      return Promise.resolve()
    },
    fileUrl: (file) => Promise.resolve(file.path),
  }), [])
  if (!start) {
    return <CalendarScreen trip={trip} warns onOpen={setStart} actions={<button type="button" className="button quiet" onClick={() => setStart({})}>Back to the plan</button>} />
  }
  return (
    <PlanScreen
      trip={trip}
      start={start}
      editor={editor}
      bookingEditor={bookingEditor}
      actions={<>
        <Link to="/" className="button quiet" onClick={forgetDraft}>Leave the example</Link>
        <button type="button" className="button quiet" onClick={() => setStart(null)}>Calendar</button>
      </>}
    />
  )
}
