import { useQuery } from '@tanstack/react-query'
import { useContext, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useOnline } from '../../lib/offline'
import { UserContext } from '../auth/session'
import { CalendarScreen } from '../calendar/CalendarScreen'
import { PlanScreen, type PlanStart } from '../plan/PlanScreen'
import { viewTrip } from './api'

const FIVE_MINUTES = 300_000

/** Where a view link leads, with or without an account. Nothing of it is kept on the device. */
export function ViewScreen() {
  const token = useLocation().hash.slice(1)
  const user = useContext(UserContext)
  const online = useOnline()
  /** Where the plan opens, or null while the calendar is shown. */
  const [start, setStart] = useState<PlanStart | null>({})
  const { data: trip, isPending, isError, refetch } = useQuery({
    queryKey: ['view', token], queryFn: () => viewTrip(token), gcTime: 0, refetchInterval: FIVE_MINUTES,
  })

  if (isPending) return <p className="page-message" role="status">{online ? 'Opening the trip' : 'Connect to the internet to see this trip.'}</p>
  if (trip && !start) {
    return <CalendarScreen trip={trip} onOpen={setStart} actions={<button type="button" className="button quiet" onClick={() => setStart({})}>Back to the plan</button>} />
  }
  if (trip) {
    return (
      <PlanScreen
        key={token}
        trip={trip}
        start={start ?? undefined}
        actions={<>
          <p className="view-only">View only</p>
          <button type="button" className="button quiet" onClick={() => setStart(null)}>Calendar</button>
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
