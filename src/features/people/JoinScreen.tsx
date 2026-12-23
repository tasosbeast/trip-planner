import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { formatDay } from '../../lib/dates'
import { Waiting } from '../../ui/Waiting'
import { useUser } from '../auth/session'
import { joinTrip, previewInvite } from './api'

/** Where an invite link leads, once signed in. */
export function JoinScreen() {
  const token = useLocation().hash.slice(1)
  const user = useUser()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const { data: invitation, isPending, isError, refetch } = useQuery({
    queryKey: ['invitation', user.id, token], queryFn: () => previewInvite(token), gcTime: 0,
  })

  if (isPending) return <Waiting>Opening the invitation</Waiting>
  if (isError) {
    return (
      <p className="page-message" role="alert">
        The invitation could not load. <button type="button" className="link" onClick={() => void refetch()}>Try again</button>
      </p>
    )
  }
  if (!invitation) {
    return (
      <p className="page-message">
        This invite link no longer works. Ask for a new one, or <Link to="/">go to your trips</Link>.
      </p>
    )
  }
  if (invitation.joined && !busy) return <Navigate to={`/trips/${invitation.tripId}`} replace />

  async function join() {
    setBusy(true)
    setFailed(false)
    try {
      const tripId = await joinTrip(token)
      queryClient.removeQueries({ queryKey: ['trip', user.id, tripId] })
      void queryClient.invalidateQueries({ queryKey: ['trips'] })
      await navigate(`/trips/${tripId}`, { replace: true })
    } catch {
      setFailed(true)
      setBusy(false)
      void refetch()
    }
  }

  return (
    <main className="join">
      <p>{invitation.invitedBy} invited you to</p>
      <h1>{invitation.name}</h1>
      <p>
        {formatDay(invitation.startDate, { day: 'numeric', month: 'long' })} to{' '}
        {formatDay(invitation.endDate, { day: 'numeric', month: 'long', year: 'numeric' })}
      </p>
      <p>You will see the whole plan and can change it. The others on the trip see your name.</p>
      {failed && <p className="form-error" role="alert">You did not join. Check your connection, then try again.</p>}
      <div className="join-actions">
        <button type="button" className="button primary" disabled={busy} onClick={() => void join()}>Join trip</button>
        <Link to="/" className="button quiet">Not now</Link>
      </div>
    </main>
  )
}
