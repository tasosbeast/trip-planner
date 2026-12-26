import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useOnline } from '../../lib/offline'
import type { Trip } from '../../lib/types'
import { NOT_SAVED } from '../../lib/whyNotSaved'
import { Dialog } from '../../ui/Dialog'
import { Toast } from '../../ui/Toast'
import { Waiting } from '../../ui/Waiting'
import { FeedbackDialog } from '../feedback/FeedbackDialog'
import { useUser } from '../auth/session'
import { CalendarScreen } from '../calendar/CalendarScreen'
import { PeopleDialog } from '../people/PeopleDialog'
import { listPacking } from '../packing/api'
import { PlanScreen, type PlanStart } from '../plan/PlanScreen'
import { dayNow } from '../today/steps'
import { TodayScreen } from '../today/TodayScreen'
import { RideScreen } from '../ride/RideScreen'
import { WalkScreen } from '../walk/WalkScreen'
import { deleteTrip, getTrip, updateTrip } from './api'
import { bookingEditor, listBookings } from './bookingsApi'
import { listItems } from './itemsApi'
import { useSkippedMeals } from './mealsApi'
import { StopMenu } from '../plan/StopMenu'
import { TripBar } from './TripBar'
import { TripForm } from './TripForm'
import { isNewHere, Walkthrough } from '../plan/Walkthrough'
import { useLiveTrip } from './useLiveTrip'
import { useTripEditor } from './useTripEditor'

export function TripScreen({ view = 'plan' }: { view?: 'plan' | 'today' | 'calendar' | 'walk' | 'ride' }) {
  const { tripId = '', placeId = '' } = useParams()
  const user = useUser()
  const navigate = useNavigate()
  const location = useLocation()
  const [start] = useState(location.state as PlanStart | null)
  // Used once, so a reload or going back does not open the same thing again.
  useEffect(() => {
    if (location.state) void navigate('.', { replace: true, state: null })
  }, [location.state, navigate])
  const queryClient = useQueryClient()
  const online = useOnline()
  const [open, setOpen] = useState<'edit' | 'feedback' | 'delete' | 'people' | null>(null)
  // Not when something else was asked for, such as a place to eat.
  const [showingAround, setShowingAround] = useState(() => view === 'plan' && !start && isNewHere())
  const [deleteFailed, setDeleteFailed] = useState(false)
  const itemsKey = useMemo(() => ['items', user.id, tripId], [user.id, tripId])
  const { editor: stopEditor, failed, dismiss } = useTripEditor(tripId, itemsKey)
  const summary = useQuery({ queryKey: ['trip', user.id, tripId], queryFn: () => getTrip(tripId) })
  const items = useQuery({ queryKey: itemsKey, queryFn: () => listItems(tripId), enabled: !!summary.data })
  const bookingsKey = useMemo(() => ['bookings', user.id, tripId], [user.id, tripId])
  const bookings = useQuery({ queryKey: bookingsKey, queryFn: () => listBookings(tripId), enabled: !!summary.data })
  const bookingChanges = useMemo(
    () => bookingEditor(tripId, () => queryClient.invalidateQueries({ queryKey: bookingsKey })),
    [tripId, queryClient, bookingsKey],
  )
  // Read ahead, so the list can also be opened without a connection.
  useQuery({ queryKey: ['packing', user.id, tripId], queryFn: () => listPacking(tripId), enabled: !!summary.data })
  useLiveTrip(tripId, user.id, !!summary.data && online)
  const meals = useSkippedMeals(user.id, tripId, !!summary.data)
  const { skippedMeals, skipMeal } = meals
  const editor = useMemo(() => ({ ...stopEditor, skipMeal }), [stopEditor, skipMeal])
  const trip = useMemo<Trip | null>(
    () => (summary.data && items.data && bookings.data ? { ...summary.data, items: items.data, bookings: bookings.data, skippedMeals: skippedMeals ?? [] } : null),
    [summary.data, items.data, bookings.data, skippedMeals],
  )

  if (summary.isPending || (summary.data && (items.isPending || bookings.isPending || meals.isLoading))) return <Waiting>Opening the trip</Waiting>
  if (!trip && (summary.isError || items.isError || bookings.isError)) {
    return (
      <p className="page-message" role="alert">
        The trip could not load.{' '}
        <button type="button" className="link" onClick={() => void queryClient.refetchQueries({ predicate: ({ state }) => state.status === 'error' })}>Try again</button>
      </p>
    )
  }
  if (!trip) {
    return (
      <p className="page-message">
        This trip does not exist, or you are not on it. <Link to="/">Go to your trips</Link>
      </p>
    )
  }

  const day = dayNow(trip, new Date())?.day
  if (view === 'today') {
    return (
      <>
        <TripBar current="today" tripId={tripId} day={day} />
        <TodayScreen
          trip={trip}
          readOnly={!online}
          bookingEditor={bookingChanges}
          actions={<Link to="/" className="button quiet on-phone">Your trips</Link>}
        />
      </>
    )
  }

  if (view === 'ride') return <RideScreen trip={trip} placeId={placeId} />
  if (view === 'walk') return <WalkScreen trip={trip} placeId={placeId} />

  if (view === 'calendar') {
    return (
      <>
        <TripBar current="calendar" tripId={tripId} day={day} />
        <CalendarScreen trip={trip} warns onOpen={(at) => void navigate(`/trips/${tripId}`, { state: at })} />
      </>
    )
  }

  async function remove() {
    setDeleteFailed(false)
    try {
      await deleteTrip(tripId)
    } catch {
      setDeleteFailed(true)
      return
    }
    void queryClient.invalidateQueries({ queryKey: ['trips'] })
    await navigate('/', { replace: true })
  }

  return (
    <>
      <PlanScreen
        trip={trip}
        start={start ?? undefined}
        bar={{ tripId, day }}
        editor={editor}
        readOnly={!online}
        bookingEditor={bookingChanges}
        actions={
          <>
            <Link to="/" className="button quiet on-phone">Your trips</Link>
            <Link to={`/trips/${tripId}/calendar`} className="button quiet on-phone">Calendar</Link>
            {/* The bar at the top of a wider screen has the packing list, and offline there is nothing else in here. */}
            <StopMenu label="More about this trip" closes className={online ? '' : 'on-phone'}>
              <Link to={`/trips/${tripId}/packing`} className="on-phone">Packing list</Link>
              {online && (
                <>
                  <button type="button" onClick={() => setOpen('people')}>People</button>
                  <button type="button" onClick={() => setOpen('edit')}>Edit trip</button>
                  <button type="button" onClick={() => setShowingAround(true)}>Show me around</button>
                  <button type="button" onClick={() => setOpen('feedback')}>Send feedback</button>
                  {trip.ownerId === user.id && <button type="button" className="is-remove" onClick={() => setOpen('delete')}>Delete trip</button>}
                </>
              )}
            </StopMenu>
          </>
        }
      />
      {(failed || meals.failed) && <Toast onClose={() => { dismiss(); meals.dismiss() }}>{failed ?? NOT_SAVED}</Toast>}
      {showingAround && online && <Walkthrough hasStops={trip.items.length > 0} onClose={() => setShowingAround(false)} />}
      {open === 'feedback' && <FeedbackDialog onClose={() => setOpen(null)} />}
      {open === 'edit' && (
        <Dialog label="Edit trip" onClose={() => setOpen(null)}>
          <TripForm
            trip={trip}
            hasBookings={trip.bookings.length > 0}
            stopDays={trip.items.flatMap((i) => (i.dayIndex === null ? [] : [i.dayIndex]))}
            onCancel={() => setOpen(null)}
            onSave={async (input) => {
              queryClient.setQueryData(['trip', user.id, tripId], await updateTrip(tripId, input))
              void queryClient.invalidateQueries({ queryKey: ['trips'] })
              void queryClient.invalidateQueries({ queryKey: itemsKey })
              setOpen(null)
            }}
          />
        </Dialog>
      )}
      {open === 'people' && (
        <Dialog label="People" onClose={() => setOpen(null)}>
          <PeopleDialog
            trip={trip}
            userId={user.id}
            onClose={() => setOpen(null)}
            onLeft={() => {
              void queryClient.invalidateQueries({ queryKey: ['trips'] })
              void navigate('/', { replace: true })
            }}
          />
        </Dialog>
      )}
      {open === 'delete' && (
        <Dialog label="Delete trip" onClose={() => setOpen(null)}>
          <div className="fields">
            <h2>Delete “{trip.name}”?</h2>
            <p>The trip, its plan, its bookings, their files, its expenses and its packing list are removed for everyone. This cannot be undone.</p>
            {deleteFailed && <p className="form-error" role="alert">The trip was not deleted. Check your connection, then try again.</p>}
            <div className="actions">
              <button type="button" className="button quiet" autoFocus onClick={() => setOpen(null)}>Keep trip</button>
              <button type="button" className="button danger" onClick={() => void remove()}>Delete trip</button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  )
}
