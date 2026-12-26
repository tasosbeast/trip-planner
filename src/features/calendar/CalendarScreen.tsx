import { Printer, TriangleAlert } from 'lucide-react'
import { useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from 'react'
import { dayColor } from '../../lib/dayColors'
import { formatDay, today } from '../../lib/dates'
import { timeOf } from '../../lib/hours'
import type { Trip } from '../../lib/types'
import { BookingIcon } from '../bookings/BookingIcon'
import type { PlanStart } from '../plan/PlanScreen'
import { useLegs } from '../plan/useLegs'
import { calendarDays, calendarWeeks, hoursShown, type CalendarDay, type Entry, type Hours } from './calendar'

type Props = {
  trip: Trip
  actions?: ReactNode
  /** For those who can change the plan: says which stops overlap. */
  warns?: boolean
  /** Opens the plan where something was pressed. */
  onOpen: (start: PlanStart) => void
}

/** Minutes with room for one line only. */
const SHORT = 60
const MOST_WARNINGS = 3
const short = (date: string) => formatDay(date, { day: 'numeric', month: 'short' })

/** The whole trip at a glance, like a calendar. Only for reading, and for paper. */
export function CalendarScreen({ trip, actions, warns = false, onOpen }: Props) {
  const legs = useLegs(trip.items, trip.bookings, trip.startDate)
  const days = useMemo(() => {
    const all = calendarDays(trip, legs)
    return warns ? all : all.map((d) => ({ ...d, entries: d.entries.map((e) => ({ ...e, overlaps: undefined })) }))
  }, [trip, legs, warns])
  const [weeks, hours] = [calendarWeeks(days), hoursShown(days)]
  const isEmpty = days.every((d) => d.entries.length === 0 && d.top.length === 0)
  const hasEstimates = days.some((d) => d.entries.some((e) => !e.isSet))

  const tight = days.flatMap((d) => d.entries.flatMap((e) => (e.overlaps ? [{ day: d, entry: e }] : [])))

  // A phone shows a few days at a time, so during the trip it starts at the day it is.
  const row = useRef<HTMLDivElement>(null)
  const dates = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const day = row.current?.querySelector(`[data-date="${today()}"]`)
    if (row.current && day) row.current.scrollLeft += day.getBoundingClientRect().left - row.current.getBoundingClientRect().left - (parseFloat(getComputedStyle(row.current).scrollPaddingLeft) || 0)
  }, [])

  // Browsers offer the title of the page as the name of the PDF.
  useEffect(() => {
    const before = document.title
    document.title = trip.name
    return () => { document.title = before }
  }, [trip.name])

  return (
    <main className="budget calendar">
      <header className="trips-header">
        <div>
          {actions && <div className="calendar-actions">{actions}</div>}
          <h1>{trip.name}</h1>
          <p>
            {short(trip.startDate)} to {formatDay(trip.endDate, { day: 'numeric', month: 'short', year: 'numeric' })}
            {hasEstimates && <small>Times with “about” are estimates.</small>}
          </p>
        </div>
        {!isEmpty && (
          <button type="button" className="button primary calendar-print" aria-label="Print or save as PDF" onClick={() => window.print()}>
            <Printer size={18} aria-hidden="true" /> <span>Print or save as</span> PDF
          </button>
        )}
      </header>
      {tight.length > 0 && (
        <ul className="calendar-tight" aria-label="Stops that overlap">
          {tight.slice(0, MOST_WARNINGS).map(({ day, entry }) => (
            <li key={entry.id}>
              <button type="button" onClick={() => onOpen({ day: day.index, stop: entry.id })}>
                <TriangleAlert size={16} aria-hidden="true" />
                <span>{short(day.date)}, {entry.title}: {entry.overlaps?.replace(/^O/, 'o')}</span>
              </button>
            </li>
          ))}
          {tight.length > MOST_WARNINGS && <li>And {tight.length - MOST_WARNINGS} more, marked below</li>}
        </ul>
      )}
      {isEmpty
        ? <p>Nothing is on a day yet. Add stops, stays or tickets to the plan, and they show up here.</p>
        : (
          <>
          {/* On a phone the page itself scrolls, so the dates that stay at the top are outside of what is swiped, and follow it. */}
          <div ref={dates} className="weeks-dates" aria-hidden="true">
            {days.map((day) => <span key={day.date} style={{ '--day': dayColor(day.index) } as CSSProperties}><small>{formatDay(day.date, { weekday: 'short' })}</small>{short(day.date)}</span>)}
          </div>
          <div ref={row} className="weeks" onScroll={(e) => { if (dates.current) dates.current.scrollLeft = e.currentTarget.scrollLeft }} style={{ '--hours': (hours.to - hours.from) / 60 } as CSSProperties}>
            {weeks.map((week) => <WeekGrid key={week[0]?.date} days={week} hours={hours} fills={weeks.length === 1} onOpen={onOpen} />)}
          </div>
          </>
        )}
    </main>
  )
}

function WeekGrid({ days, hours: { from, to }, fills, onOpen }: { days: CalendarDay[]; hours: Hours; fills: boolean; onOpen: Props['onOpen'] }) {
  const hours = Array.from({ length: (to - from) / 60 }, (_, i) => from + i * 60)
  return (
    <section className="week" aria-label={`${short(days[0]?.date ?? '')} to ${short(days.at(-1)?.date ?? '')}`} style={{ '--columns': fills ? days.length : 7 } as CSSProperties}>
      <div className="week-hours" aria-hidden="true">
        <div>{hours.slice(1).map((h) => <span key={h} style={{ '--at': (h - from) / 60 } as CSSProperties}>{timeOf(h)}</span>)}</div>
      </div>
      {days.map((day) => <DayColumn key={day.date} day={day} from={from} onOpen={onOpen} />)}
    </section>
  )
}

function DayColumn({ day: { index, date, top, entries }, from, onOpen }: { day: CalendarDay; from: number; onOpen: Props['onOpen'] }) {
  return (
    <article className="week-day" data-date={date} style={{ '--day': dayColor(index) } as CSSProperties}>
      <h2><span>{formatDay(date, { weekday: 'short' })}</span> {short(date)}</h2>
      <ul className="week-top">
        {top.map(({ booking, label, time }) => (
          <li key={booking.id}>
            <button type="button" onClick={() => onOpen({ day: index, booking: booking.id })}>
              <BookingIcon kind={booking.kind} />
              <span><small>{[label, time].filter(Boolean).join(' ')}</small> {booking.title}</span>
            </button>
          </li>
        ))}
      </ul>
      <ol className="week-entries">
        {entries.map((entry) => <EntryRow key={entry.id} entry={entry} from={from} onOpen={() => onOpen(entry.booking ? { day: index, booking: entry.id } : { day: index, stop: entry.id })} />)}
      </ol>
      {entries.length === 0 && top.length === 0 && <p className="week-free">Nothing planned</p>}
    </article>
  )
}

function EntryRow({ entry: { title, booking, overlaps, when, at, until, isSet, lane, lanes }, from, onOpen }: { entry: Entry; from: number; onOpen: () => void }) {
  const place = { '--at': (at - from) / 60, '--long': Math.min(until, 1440) / 60 - at / 60, '--lane': lane, '--lanes': lanes } as CSSProperties
  return (
    <li className={`week-entry${booking ? ' is-booking' : ''}${isSet ? '' : ' is-estimate'}${until - at < SHORT ? ' is-short' : ''}`} style={place}>
      <button type="button" title={overlaps ? `${title}. ${overlaps}` : title} onClick={onOpen}>
        <time>{when ?? `${isSet ? '' : 'about '}${timeOf(at)}`}</time>
        <span>{booking && <BookingIcon kind={booking.kind} />}{overlaps && <TriangleAlert className="is-tight" aria-label="Overlaps" />}{title}</span>
      </button>
    </li>
  )
}
