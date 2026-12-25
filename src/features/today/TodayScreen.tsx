import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router'
import { addDays, formatDay, tripDays, tripStatus } from '../../lib/dates'
import { dayColor } from '../../lib/dayColors'
import { openings, timeOf } from '../../lib/hours'
import { formatMinutes } from '../../lib/travelTime'
import type { Trip } from '../../lib/types'
import { transitFor } from '../../services/transit'
import { BookingDialogs, type OpenBooking } from '../bookings/BookingDialogs'
import { DayBookings } from '../bookings/BookingList'
import { bookingsOnDay } from '../bookings/bookingOps'
import type { BookingEditor } from '../bookings/editor'
import { itemsForDay } from '../plan/groupItems'
import { hoursProblems } from '../plan/hoursCheck'
import { MEALS, missingMeals, type MissingMeal } from '../plan/meals'
import type { PlanStart } from '../plan/PlanScreen'
import { directionsUrl, TRAVEL_LABELS } from '../plan/travel'
import { useLegs } from '../plan/useLegs'
import { useTripWeather } from '../weather/useTripWeather'
import { WeatherCredit, WeatherCard } from '../weather/Weather'
import { BE_EARLY, dayNow, daySteps, leaveFor, staysOn, whereInDay, type Now, type Step, type Way } from './steps'
import { useNow } from './useNow'

type Props = { trip: Trip; actions?: ReactNode; readOnly?: boolean; bookingEditor?: BookingEditor }

export function TodayScreen(props: Props) {
  const now = dayNow(props.trip, useNow())
  // The day before it starts, or long after, there is only the plan.
  return now ? <Today {...props} now={now} /> : <Navigate to={`/trips/${props.trip.id}`} replace />
}

function wayText({ minutes, mode, isMeasured }: Way) {
  const time = `${isMeasured ? '' : 'about '}${formatMinutes(minutes)}`
  if (mode === 'walk') return `${time} on foot`
  return mode ? `${time} by ${mode === 'plane' ? 'plane' : TRAVEL_LABELS[mode].toLowerCase()}` : `${time} on the way`
}

/** Meant to be walked, or nobody said how. */
const isWalk = ({ coords, way }: Step) => !!coords && (way?.mode ?? 'walk') === 'walk'
/** By a line with stops. */
const isRide = ({ coords, way }: Step) => !!coords && !!way && transitFor(way.mode, coords, coords) !== null

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const clockOf = (step: Step) => `${step.isSet ? '' : 'about '}${timeOf(step.isSet ? step.at : Math.round(step.at / 5) * 5)}`

/** What to do now and when to leave, for reading at a glance in the street. */
function Today({ trip, actions, readOnly = false, bookingEditor, now: { day, date, minute } }: Props & { now: Now }) {
  const [booking, setBooking] = useState<OpenBooking | null>(null)
  const items = useMemo(() => itemsForDay(trip.items, day), [trip.items, day])
  const legs = useLegs(items, trip.bookings, trip.startDate)
  const weather = useTripWeather(trip).get(date)
  const steps = daySteps(trip, legs, day, date)
  const { earlier, current, next, later } = whereInDay(steps, minute)
  const problems = hoursProblems(items, legs, tripDays(trip.startDate, trip.endDate))
  const tonight = staysOn(trip.bookings, date)
  const others = bookingsOnDay(trip.bookings, date).filter(({ booking: b }) => !tonight.includes(b) && !steps.some((s) => s.id === b.id))
  const meals = missingMeals({
    date, tripStart: trip.startDate, tripEnd: trip.endDate, items, bookings: trip.bookings,
    skipped: trip.skippedMeals.flatMap((m) => (m.dayIndex === day ? [m.meal] : [])),
  }).filter(({ meal }) => minute < MEALS[meal].to)
  const isLater = (id: string | null) => later.some((s) => s.id === id)
  const tomorrow = !next && date < trip.endDate ? daySteps(trip, [], day + 1, addDays(date, 1))[0] : undefined
  const open = (id: string) => setBooking({ mode: 'view', id })
  const plan = `/trips/${trip.id}`

  /** Opening hours that matter to the plan, or else when it closes. */
  function hoursNote(step: Step): { text: string; isWarning: boolean } | null {
    if (!step.item) return null
    const problem = problems.get(step.id)
    if (problem) return { text: problem.text, isWarning: true }
    const last = openings(step.item.hours, date)?.at(-1)
    if (!last || last.to - last.from >= 1440) return null
    return { text: `Closes ${timeOf(last.to)}${step.item.hours?.checkedOn ? '' : ' (not confirmed)'}`, isWarning: false }
  }
  const mealRow = ({ meal, beforeId }: MissingMeal) => (
    <li key={meal} className="today-gap">
      <span className="today-time" />
      <span className="today-what">
        <span>No place for {meal} yet</span>
        {!readOnly && <Link to={plan} state={{ day, meal: { meal, beforeId } } satisfies PlanStart}>Find a place</Link>}
      </span>
    </li>
  )

  return (
    <main className="today" style={{ '--day': dayColor(day) } as CSSProperties}>
      {actions && <div className="trip-actions">{actions}</div>}
      <header>
        <h1>{formatDay(date, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')}</h1>
        <p><strong>{tripStatus(trip.startDate, trip.endDate, date)}</strong> {trip.name}</p>
        <WeatherCard weather={weather} />
      </header>

      {current && (
        <p className="today-current">
          By the plan you are {current.booking ? 'on ' : 'at '}<strong>{current.title}</strong>
          {current.until < 1440 && ` until ${current.booking ? '' : 'about '}${timeOf(current.booking ? current.until : Math.round(current.until / 5) * 5)}`}.
          {current.item && isWalk(current) && <> <Link to={`${plan}/walk/${current.id}`}>Not there yet? Walk there</Link></>}
        </p>
      )}

      {next ? (
        <section className="today-next" aria-labelledby="today-next">
          <h2 id="today-next"><small>Next</small> {next.title}</h2>
          <NextWhen step={next} minute={minute} />
          <StepNotes step={next} hours={hoursNote(next)} />
          <div className="today-buttons">
            {isWalk(next) && <Link className="button primary" to={`${plan}/walk/${next.id}`}>Start walking</Link>}
            {isRide(next) && <Link className="button primary" to={`${plan}/ride/${next.id}`}>Start the ride</Link>}
            {next.coords && (
              <a className={`button ${isWalk(next) || isRide(next) ? 'quiet' : 'primary'}`} href={directionsUrl(null, next.coords, next.way?.mode ?? null)} target="_blank" rel="noreferrer">
                {isWalk(next) || isRide(next) ? 'Google Maps' : 'Directions'}
              </a>
            )}
            {next.booking && <button type="button" className="button quiet" onClick={() => open(next.id)}>Open the ticket</button>}
            {next.item?.link && <a className="button quiet" href={next.item.link} target="_blank" rel="noreferrer">Website</a>}
          </div>
        </section>
      ) : (
        <section className="today-next" aria-labelledby="today-next">
          <h2 id="today-next">{steps.length === 0 ? 'Nothing is planned for today' : current || meals.length > 0 ? 'Nothing else is planned today' : 'That was everything for today'}</h2>
          {tomorrow && <p>Tomorrow starts with {tomorrow.title}{tomorrow.isSet && ` at ${timeOf(tomorrow.at)}`}.</p>}
          {steps.length === 0 && <div className="today-buttons"><Link className="button primary" to={plan} state={{ day } satisfies PlanStart}>Plan this day</Link></div>}
        </section>
      )}

      {(later.length > 0 || meals.length > 0) && (
        <section aria-labelledby="today-later">
          <h2 id="today-later">Later</h2>
          <ol className="today-list">
            {meals.filter((m) => m.beforeId !== null && !isLater(m.beforeId)).map(mealRow)}
            {later.flatMap((step) => {
              const hours = hoursNote(step)
              return [
                ...meals.filter((m) => m.beforeId === step.id).map(mealRow),
                <li key={step.id}>
                  <span className="today-time">{clockOf(step)}</span>
                  <span className="today-what">
                    {step.booking ? <button type="button" className="link" onClick={() => open(step.id)}>{step.title}</button> : <span>{step.title}</span>}
                    {step.way && <small>{upper(wayText(step.way))}</small>}
                    {hours && <small className={hours.isWarning ? 'today-warning' : undefined}>{hours.text}</small>}
                  </span>
                </li>,
              ]
            })}
            {meals.filter((m) => m.beforeId === null).map(mealRow)}
          </ol>
        </section>
      )}

      {tonight.length > 0 && (
        <section aria-labelledby="today-tonight">
          <h2 id="today-tonight">Tonight</h2>
          {tonight.map((stay) => (
            <div key={stay.id} className="today-stay">
              <button type="button" className="link" onClick={() => open(stay.id)}>{stay.title}</button>
              {stay.startDate === date && stay.startTime && <p>Check in from {stay.startTime}</p>}
              {stay.address && <p>{stay.address}</p>}
              {stay.bookingRef && <p>Booking reference <strong>{stay.bookingRef}</strong></p>}
              {stay.coords && (
                <p className="today-ways">
                  <Link to={`${plan}/walk/${stay.id}`} aria-label={`Walk there: ${stay.title}`}>Walk there</Link>
                  <a href={directionsUrl(null, stay.coords, null)} target="_blank" rel="noreferrer" aria-label={`Directions to ${stay.title}`}>Directions</a>
                </p>
              )}
            </div>
          ))}
        </section>
      )}

      {others.length > 0 && (
        <section aria-labelledby="today-bookings">
          <h2 id="today-bookings">Also today</h2>
          <DayBookings entries={others} onOpen={open} />
        </section>
      )}

      {earlier.length > 0 && (
        <section aria-labelledby="today-earlier">
          <h2 id="today-earlier">Earlier</h2>
          <ol className="today-list is-past">
            {earlier.map((step) => (
              <li key={step.id}>
                <span className="today-time">{clockOf(step)}</span>
                <span className="today-what">
                  {step.booking ? <button type="button" className="link" onClick={() => open(step.id)}>{step.title}</button> : <span>{step.title}</span>}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {weather && <WeatherCredit />}
      <BookingDialogs
        trip={trip} open={booking} onOpen={setBooking} editor={bookingEditor} readOnly={readOnly}
        near={next?.coords ?? items.find((i) => i.coords)?.coords ?? tonight[0]?.coords ?? null}
      />
    </main>
  )
}

function NextWhen({ step, minute }: { step: Step; minute: number }) {
  const leave = leaveFor(step, minute)
  const { way, booking } = step
  const early = booking && BE_EARLY[booking.kind]
  const start = booking
    ? `Leaves at ${timeOf(step.at)}${early ? `, be there ${formatMinutes(early)} before` : ''}`
    : step.isSet ? `Be there at ${timeOf(step.at)}` : `Planned for ${clockOf(step)}`
  if (!leave || !way) {
    return <><p className="today-leave">{upper(clockOf(step))}</p>{booking && <p>{start}.</p>}</>
  }
  return (
    <>
      <p className="today-leave">
        {leave.kind === 'now' ? (step.isSet ? 'Leave now' : 'Leave when you are ready') : <>{leave.isSet ? 'Leave by' : 'Leave about'} <strong>{timeOf(leave.at)}</strong></>}
      </p>
      {leave.kind === 'now' && leave.isLate && <p className="today-warning">You would get there about {timeOf(leave.arrive)}.</p>}
      <p>{start}. {upper(wayText(way))} from {way.fromName}.</p>
    </>
  )
}

function StepNotes({ step: { item, booking }, hours }: { step: Step; hours: { text: string; isWarning: boolean } | null }) {
  const ref = (item ?? booking)?.bookingRef
  return (
    <>
      {hours && <p className={hours.isWarning ? 'today-warning' : undefined}>{hours.text}</p>}
      {ref && <p>Booking reference <strong>{ref}</strong></p>}
      {item?.notes && <p className="today-notes">{item.notes}</p>}
    </>
  )
}
