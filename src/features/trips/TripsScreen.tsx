import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router'
import { CONTACT_URL } from '../../lib/contact'
import { dayColor } from '../../lib/dayColors'
import { formatDay, today, tripDays, tripStatus } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { useOnline } from '../../lib/offline'
import { supabase } from '../../lib/supabase'
import type { TripSummary } from '../../lib/types'
import { Dialog } from '../../ui/Dialog'
import { useUser } from '../auth/session'
import { countNewFeedback } from '../feedback/api'
import { FeedbackDialog } from '../feedback/FeedbackDialog'
import { createTrip, listOverviews, type Overview } from './api'
import { NextTrip } from './NextTrip'
import { TripForm } from './TripForm'
import { useTrips } from './useTrips'
import { World } from './World'

export function TripsScreen() {
  const user = useUser()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [creating, setCreating] = useState(false)
  const [writing, setWriting] = useState(false)
  const { data: trips, isError, refetch } = useTrips(user.id)
  const online = useOnline()
  // Only for the map and the memories, so the page never waits for it.
  const { data: overviews = [] } = useQuery({ queryKey: ['trip-overviews', user.id], queryFn: listOverviews })
  // null for everyone but who runs the app.
  const { data: newFeedback = null } = useQuery({ queryKey: ['new-feedback', user.id], queryFn: countNewFeedback })
  const [activeId, setActiveId] = useState<string | null>(null)
  const now = today()
  const upcoming = trips?.filter((t) => t.endDate >= now) ?? []
  const [next, ...later] = upcoming
  const past = trips?.filter((t) => t.endDate < now).reverse() ?? []

  return (
    <main className="trips-page">
      <World
        activeId={activeId}
        trips={(trips ?? []).flatMap((t, i) => {
          const overview = overviews.find((o) => o.tripId === t.id)
          return overview ? [{ ...overview, color: dayColor(i), next: t.id === next?.id }] : []
        })}
      />
      <div className="trips">
      <header className="trips-header">
        <h1>Your trips</h1>
        <Link to="/year" className="button quiet">Year</Link>
        <button type="button" className="button quiet" onClick={() => void supabase.auth.signOut({ scope: 'local' })}>Sign out</button>
        {online && <button type="button" className="button primary" onClick={() => setCreating(true)}>New trip</button>}
      </header>

      {isError && (
        <p role="alert">
          Your trips could not load.{' '}
          <button type="button" className="link" onClick={() => void refetch()}>Try again</button>
        </p>
      )}
      {!trips && !online && <p>Your trips are not saved on this device yet. Open them once with a connection.</p>}
      {next && <NextTrip key={next.id} trip={next} userId={user.id} now={now} color={dayColor(trips?.indexOf(next) ?? 0)} />}
      {trips && !next && (
        <section className="next-trip" aria-labelledby="next-trip">
          <h2 id="next-trip">{trips.length > 0 ? 'Where to next?' : 'Where to first?'}</h2>
          <p>
            Pick the dates, and start collecting places to see.
            {trips.length === 0 && <> Or <Link to="/example">look at an example</Link>.</>}
          </p>
          {online && <button type="button" className="button primary" onClick={() => setCreating(true)}>Plan a trip</button>}
        </section>
      )}
      {later.length > 0 && (
        <>
          <h2>Later</h2>
          <TripList trips={later} now={now} overviews={overviews} onActive={setActiveId} />
        </>
      )}
      {past.length > 0 && (
        <>
          <h2>Past trips</h2>
          <TripList trips={past} now={now} overviews={overviews} onActive={setActiveId} />
        </>
      )}

      <div className="send-feedback">
        <Link to="/account" className="button quiet">Account</Link>
        {online && <button type="button" className="button quiet" onClick={() => setWriting(true)}>Send feedback</button>}
        {online && newFeedback !== null && <Link to="/feedback" className="button quiet">Read feedback{newFeedback > 0 && ` (${newFeedback} new)`}</Link>}
        {online && newFeedback !== null && <Link to="/numbers" className="button quiet">Numbers</Link>}
      </div>

      {writing && <FeedbackDialog onClose={() => setWriting(false)} />}
      {creating && (
        <Dialog label="New trip" onClose={() => setCreating(false)}>
          <TripForm
            onCancel={() => setCreating(false)}
            onSave={async (input) => {
              const trip = await createTrip(input)
              void queryClient.invalidateQueries({ queryKey: ['trips'] })
              await navigate(`/trips/${trip.id}`)
            }}
          />
        </Dialog>
      )}
      </div>
      <p className="map-credit">
        Map: <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">© OpenMapTiles</a>{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>{' '}
        <Link to="/privacy">Privacy</Link>{' '}
        <a href={CONTACT_URL} target="_blank" rel="noreferrer">Contact</a>
      </p>
    </main>
  )
}

/** What is left of a trip once it is over. */
function memory(trip: TripSummary, overview: Overview | undefined) {
  const count = (n: number, thing: string) => (n > 0 ? [`${n} ${thing}${n === 1 ? '' : 's'}`] : [])
  return [
    ...count(tripDays(trip.startDate, trip.endDate).length, 'day'),
    ...count(overview?.stops ?? 0, 'stop'),
    ...count(overview?.flights ?? 0, 'flight'),
  ].join(', ')
}

type ListProps = { trips: TripSummary[]; now: string; overviews: Overview[]; onActive: (id: string | null) => void }

function TripList({ trips, now, overviews, onActive }: ListProps) {
  return (
    <ul className="trip-list">
      {trips.map((trip) => (
        <li key={trip.id} onPointerEnter={() => onActive(trip.id)} onPointerLeave={() => onActive(null)} onFocus={() => onActive(trip.id)} onBlur={() => onActive(null)}>
          <Link to={`/trips/${trip.id}`} className="trip-row">
            <span className="trip-name">{trip.name}</span>
            <span className="trip-status">{trip.endDate < now ? memory(trip, overviews.find((o) => o.tripId === trip.id)) : tripStatus(trip.startDate, trip.endDate, now)}</span>
            <span className="trip-dates">
              {formatDay(trip.startDate, { day: 'numeric', month: 'short' })} to{' '}
              {formatDay(trip.endDate, { day: 'numeric', month: 'short', year: 'numeric' })}
              {(trip.people ?? 1) > 1 && <span>{trip.people} people</span>}
              {trip.budget !== null && <span>{formatMoney(trip.budget, trip.currency)} budget</span>}
            </span>
            {/* The trip's length in the same colours as its days. */}
            <span className="trip-line" aria-hidden="true">
              {tripDays(trip.startDate, trip.endDate).map((date, i) => (
                <span key={date} style={{ background: dayColor(i), '--i': i } as CSSProperties} />
              ))}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
