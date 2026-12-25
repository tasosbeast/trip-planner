import { useQuery } from '@tanstack/react-query'
import { useContext } from 'react'
import { Link, useLocation } from 'react-router'
import { useOnline } from '../../lib/offline'
import { UserContext } from '../auth/session'
import { PlanScreen } from '../plan/PlanScreen'
import { viewTrip } from './api'

const FIVE_MINUTES = 300_000

/** Where a view link leads, with or without an account. Nothing of it is kept on the device. */
export function ViewScreen() {
  const token = useLocation().hash.slice(1)
  const user = useContext(UserContext)
  const online = useOnline()
  const { data: trip, isPending, isError, refetch } = useQuery({
    queryKey: ['view', token], queryFn: () => viewTrip(token), gcTime: 0, refetchInterval: FIVE_MINUTES,
  })

  if (isPending) return <p className="page-message" role="status">{online ? 'Opening the trip' : 'Connect to the internet to see this trip.'}</p>
  if (trip) {
    return (
      <PlanScreen
        key={token}
        trip={trip}
        actions={<>
          <p className="view-only">View only</p>
          {user && <Link to="/" className="button quiet">Your trips</Link>}
        </>}
      />
    )
  }
  if (isError) {
    return (
      <p className="page-message" role="alert">
        The trip could not load. <button type="button" className="link" onClick={() => void refetch()}>Try again</button>
      </p>
    )
  }
  return <p className="page-message">This link no longer works. Ask the person who sent it for a new one.</p>
}
