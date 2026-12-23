import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { dayColor } from '../../lib/dayColors'
import { formatDay, today, tripDays, tripStatus } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { useOnline } from '../../lib/offline'
import { supabase } from '../../lib/supabase'
import type { TripSummary } from '../../lib/types'
import { Dialog } from '../../ui/Dialog'
import { useUser } from '../auth/session'
import { createTrip } from './api'
import { TripForm } from './TripForm'
import { useTrips } from './useTrips'

export function TripsScreen() {
  const user = useUser()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [creating, setCreating] = useState(false)
  const { data: trips, isError, refetch } = useTrips(user.id)
  const online = useOnline()
  const now = today()
  const upcoming = trips?.filter((t) => t.endDate >= now) ?? []
  const past = trips?.filter((t) => t.endDate < now).reverse() ?? []

  return (
    <main className="trips">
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
      {trips?.length === 0 && (
        <p className="trips-empty">
          Where to first? Create a trip with its dates, or <Link to="/example">look at an example</Link>.
        </p>
      )}
      <TripList trips={upcoming} now={now} />
      {past.length > 0 && (
        <>
          <h2>Past trips</h2>
          <TripList trips={past} now={now} />
        </>
      )}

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
    </main>
  )
}

function TripList({ trips, now }: { trips: TripSummary[]; now: string }) {
  return (
    <ul className="trip-list">
      {trips.map((trip) => (
        <li key={trip.id}>
          <Link to={`/trips/${trip.id}`} className="trip-row">
            <span className="trip-name">{trip.name}</span>
            <span className="trip-status">{tripStatus(trip.startDate, trip.endDate, now)}</span>
            <span className="trip-dates">
              {formatDay(trip.startDate, { day: 'numeric', month: 'short' })} to{' '}
              {formatDay(trip.endDate, { day: 'numeric', month: 'short', year: 'numeric' })}
              {(trip.people ?? 1) > 1 && <span>{trip.people} people</span>}
              {trip.budget !== null && <span>{formatMoney(trip.budget, trip.currency)} budget</span>}
            </span>
            {/* The trip's length in the same colours as its days. */}
            <span className="trip-line" aria-hidden="true">
              {tripDays(trip.startDate, trip.endDate).map((date, i) => (
                <span key={date} style={{ background: dayColor(i) }} />
              ))}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
