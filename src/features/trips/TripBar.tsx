import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router'
import type { PlanStart } from '../plan/PlanScreen'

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

/** The screens of a trip: within reach of a thumb on a phone, and in a row at the top on a wider screen, which shows the plan and the map together. */
export function TripBar({ current, tripId, day, onView }: Props) {
  // A new screen starts at its top, wherever the last one was.
  useEffect(() => { document.documentElement.scrollTop = 0 }, [])
  const link = (id: TripView, label: string, path: string, state?: PlanStart, className?: string) => (
    <Link className={className} to={`/trips/${tripId}${path}`} state={state} aria-current={current === id ? 'page' : undefined}>{label}</Link>
  )
  const view = (id: 'plan' | 'map', label: string) => (onView
    ? <button type="button" className={id === 'map' ? 'bar-map' : undefined} aria-pressed={current === id} onClick={() => onView(id)}>{label}</button>
    : link(id, label, '', { day, view: id }, id === 'map' ? 'bar-map' : undefined))
  return (
    <nav className={`trip-bar${tripId ? ' is-full' : ''}`} aria-label="Trip">
      {tripId && <Link to="/" className="bar-wide bar-trips"><ArrowLeft size={16} aria-hidden /> Your trips</Link>}
      {tripId && day !== undefined && link('today', 'Today', '/today')}
      {view('plan', 'Plan')}
      {view('map', 'Map')}
      {tripId && link('budget', 'Budget', '/budget')}
      {tripId && link('packing', 'Packing', '/packing', undefined, 'bar-wide')}
      {tripId && link('calendar', 'Calendar', '/calendar', undefined, 'bar-wide')}
    </nav>
  )
}
