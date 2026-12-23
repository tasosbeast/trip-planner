import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { Trip } from '../../lib/types'
import { Dialog } from '../../ui/Dialog'
import { Toast } from '../../ui/Toast'
import { useUser } from '../auth/session'
import { PlanScreen } from '../plan/PlanScreen'
import { deleteTrip, getTrip, updateTrip } from './api'
import { listItems } from './itemsApi'
import { TripForm } from './TripForm'
import { useTripEditor } from './useTripEditor'

export function TripScreen() {
  const { tripId = '' } = useParams()
  const user = useUser()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState<'edit' | 'delete' | null>(null)
  const [deleteFailed, setDeleteFailed] = useState(false)
  const itemsKey = useMemo(() => ['items', user.id, tripId], [user.id, tripId])
  const { editor, failed, dismiss } = useTripEditor(tripId, itemsKey)
  const summary = useQuery({ queryKey: ['trip', user.id, tripId], queryFn: () => getTrip(tripId) })
  const items = useQuery({ queryKey: itemsKey, queryFn: () => listItems(tripId), enabled: !!summary.data })
  const trip = useMemo<Trip | null>(
    () => (summary.data && items.data ? { ...summary.data, items: items.data } : null),
    [summary.data, items.data],
  )

  if (summary.isPending || (summary.data && items.isPending)) return <p className="page-message" role="status">Opening the trip</p>
  if (!trip && (summary.isError || items.isError)) {
    return (
      <p className="page-message" role="alert">
        The trip could not load.{' '}
        <button type="button" className="link" onClick={() => void queryClient.refetchQueries({ queryKey: summary.isError ? ['trip'] : ['items'] })}>Try again</button>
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
        editor={editor}
        actions={
          <>
            <Link to="/" className="button quiet">Your trips</Link>
            <button type="button" className="button quiet" onClick={() => setOpen('edit')}>Edit trip</button>
            {trip.ownerId === user.id && (
              <button type="button" className="button quiet" onClick={() => setOpen('delete')}>Delete</button>
            )}
          </>
        }
      />
      {failed && <Toast onClose={dismiss}>That change was not saved, so it was undone. Check your connection, then try again.</Toast>}
      {open === 'edit' && (
        <Dialog label="Edit trip" onClose={() => setOpen(null)}>
          <TripForm
            trip={trip}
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
      {open === 'delete' && (
        <Dialog label="Delete trip" onClose={() => setOpen(null)}>
          <div className="fields">
            <h2>Delete “{trip.name}”?</h2>
            <p>The trip and its whole plan are removed for everyone. This cannot be undone.</p>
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
