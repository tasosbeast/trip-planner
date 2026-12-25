import { useEffect } from 'react'
import { Link } from 'react-router'
import type { PlanStart } from '../plan/PlanScreen'

/** The packing list and the calendar are opened from the plan, so they have no place of their own in the bar. */
export type TripView = 'today' | 'plan' | 'map' | 'budget' | 'packing' | 'calendar'

type Props = {
  current: TripView
  /** Left out in the example, which is only a plan and a map. */
  tripId?: string | undefined
  /** The day of the trip it is now, if you are on it. */
  day?: number | undefined
  /** On the plan, which holds the map as well. */
  onView?: (view: 'plan' | 'map') => void
}

/** The screens of a trip, within reach of a thumb. Wider screens have these at the top. */
export function TripBar({ current, tripId, day, onView }: Props) {
  // A new screen starts at its top, wherever the last one was.
  useEffect(() => { document.documentElement.scrollTop = 0 }, [])
  const link = (id: TripView, label: string, path: string, state?: PlanStart) => (
    <Link to={`/trips/${tripId}${path}`} state={state} aria-current={current === id ? 'page' : undefined}>{label}</Link>
  )
  const view = (id: 'plan' | 'map', label: string) => (onView
    ? <button type="button" aria-pressed={current === id} onClick={() => onView(id)}>{label}</button>
    : link(id, label, '', { day, view: id }))
  return (
    <nav className="trip-bar" aria-label="Trip">
      {tripId && day !== undefined && link('today', 'Today', '/today')}
      {view('plan', 'Plan')}
      {view('map', 'Map')}
      {tripId && link('budget', 'Budget', '/budget')}
    </nav>
  )
}
