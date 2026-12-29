import { formatDay } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import type { Trip } from '../../lib/types'
import { BookingIcon } from './BookingIcon'
import { isOutsideTrip, sortBookings, type DayBooking } from './bookingOps'

const short = (date: string) => formatDay(date, { day: 'numeric', month: 'short' })

/** Every booking of the trip in one place, including any outside its dates. */
export function BookingList({ trip, onOpen }: { trip: Trip; onOpen: (id: string) => void }) {
  const cost = trip.bookings.reduce((sum, b) => sum + (b.cost ?? 0), 0)
  return (
    <section className="day bookings" aria-labelledby="bookings-heading">
      <div className="day-heading">
        <h2 id="bookings-heading">Stays and tickets</h2>
        {cost > 0 && <span className="cost">{formatMoney(cost, trip.currency)}</span>}
      </div>
      {trip.bookings.length === 0 ? (
        <p className="empty">Hotels, flights and other tickets, with their files</p>
      ) : (
        <ul className="booking-rows">
          {sortBookings(trip.bookings).map((b) => (
            <li key={b.id}>
              <button type="button" className="booking-row" data-stay={b.kind === 'stay' ? b.id : undefined} onClick={() => onOpen(b.id)}>
                <span className="booking-icon"><BookingIcon kind={b.kind} /></span>
                <span className="booking-text">
                  <span>{b.title}</span>
                  <small>
                    {short(b.startDate)}{b.endDate !== b.startDate && ` to ${short(b.endDate)}`}
                    {b.files.length > 0 && `, ${b.files.length === 1 ? '1 file' : `${b.files.length} files`}`}
                  </small>
                  {isOutsideTrip(b, trip.startDate, trip.endDate) && <small className="outside">Outside the trip dates</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function DayBookings({ entries, onOpen }: { entries: DayBooking[]; onOpen: (id: string) => void }) {
  if (entries.length === 0) return null
  return (
    <ul className="booking-rows on-day">
      {entries.map(({ booking, label, time }) => (
        <li key={booking.id}>
          <button type="button" className="booking-row" data-stay={booking.kind === 'stay' ? booking.id : undefined} onClick={() => onOpen(booking.id)}>
            <span className="booking-icon"><BookingIcon kind={booking.kind} /></span>
            <span className="booking-text"><small>{label}</small> <span>{booking.title}</span></span>
            {time && <time>{time}</time>}
          </button>
        </li>
      ))}
    </ul>
  )
}
