import { useQuery } from '@tanstack/react-query'
import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { daysBetween, formatDay, tripStatus } from '../../lib/dates'
import type { TripSummary } from '../../lib/types'
import { bookingsOnDay } from '../bookings/bookingOps'
import { itemsForDay } from '../plan/groupItems'
import { getTrip } from './api'
import { listBookings } from './bookingsApi'
import { listItems } from './itemsApi'
import { stillMissing } from './stillMissing'

type Props = { trip: TripSummary; userId: string; now: string; color: string }

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Long names get smaller letters, so they take a few lines and not half the page. */
const nameSize = (name: string) => (name.length > 45 ? 'is-very-long' : name.length > 16 ? 'is-long' : undefined)

/** The trip you are on, or the one you are waiting for. */
export function NextTrip({ trip, userId, now, color }: Props) {
  // Shared with the trip itself, so the next trip can also be read offline without opening it first.
  useQuery({ queryKey: ['trip', userId, trip.id], queryFn: () => getTrip(trip.id) })
  const { data: items } = useQuery({ queryKey: ['items', userId, trip.id], queryFn: () => listItems(trip.id) })
  const { data: bookings } = useQuery({ queryKey: ['bookings', userId, trip.id], queryFn: () => listBookings(trip.id) })
  const until = daysBetween(now, trip.startDate)
  const missing = items && bookings && stillMissing(trip, items, bookings, now)
  const today = until <= 0 && items && bookings
    ? [
        ...bookingsOnDay(bookings, now).map(({ booking, label, time }) => ({ id: booking.id, time, title: booking.title, note: label })),
        ...itemsForDay(items, -until).map(({ id, time, title }) => ({ id, time, title, note: null })),
      ]
    : null

  return (
    <section className="next-trip" aria-labelledby="next-trip" style={{ '--day': color } as CSSProperties}>
      <h2 id="next-trip" className={nameSize(trip.name)}>
        {until > 0 ? <><span className="next-count">{count(until, 'day', 'days')}</span> to {trip.name}</> : trip.name}
      </h2>
      <p className="next-dates">
        {until <= 0 && <strong>{tripStatus(trip.startDate, trip.endDate, now)}</strong>}
        {formatDay(trip.startDate, { day: 'numeric', month: 'long' })} to {formatDay(trip.endDate, { day: 'numeric', month: 'long', year: 'numeric' })}
        {(trip.people ?? 1) > 1 && `, ${trip.people} people`}
      </p>
      {today && (
        today.length === 0 ? <p>Nothing is planned for today.</p> : (
          <ul className="next-today" aria-label="Today">
            {today.map(({ id, time, title, note }) => <li key={id}><time>{time ?? ''}</time><span>{title}{note && <small>{note}</small>}</span></li>)}
          </ul>
        )
      )}
      {missing && (
        missing.days + missing.nights === 0
          ? until > 0 && <p>Every day has a plan, and every night a bed.</p>
          : (
            <ul className="next-missing" aria-label="Still missing">
              {missing.days > 0 && <li>{count(missing.days, 'day has', 'days have')} no plan yet</li>}
              {missing.nights > 0 && <li>{count(missing.nights, 'night has', 'nights have')} no place to stay</li>}
            </ul>
          )
      )}
      <Link to={until > 0 ? `/trips/${trip.id}` : `/trips/${trip.id}/today`} className="button primary" aria-label={`Open the trip: ${trip.name}`}>Open the trip</Link>
    </section>
  )
}
