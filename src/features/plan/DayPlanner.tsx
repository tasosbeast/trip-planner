import { useMemo, useState, type CSSProperties } from 'react'
import { dayColor } from '../../lib/dayColors'
import { today } from '../../lib/dates'
import { formatMinutes } from '../../lib/travelTime'
import type { Trip } from '../../lib/types'
import { hasHours } from './hoursCheck'
import { planDays, type Pace } from './planDays'
import type { Arrangement } from './planOps'

const PACES: Record<Pace, string> = {
  relaxed: 'Relaxed, until about 17:00', normal: 'Normal, until about 19:00', full: 'Full, until about 22:00',
}

type Props = {
  trip: Trip
  dayLabels: string[]
  onApply: (changes: Arrangement[], placed: number) => void
  onClose: () => void
}

/** To the nearest 5 minutes, since these are estimates. */
const clockText = (exact: number) => {
  const minutes = Math.round(exact / 5) * 5
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** Shows a suggested plan. Nothing changes until it is used. */
export function DayPlanner({ trip, dayLabels, onApply, onClose }: Props) {
  const [pace, setPace] = useState<Pace>('normal')
  const [rearrange, setRearrange] = useState(false)
  const plan = useMemo(
    () => planDays({ ...trip, today: today(), pace, rearrange }),
    [trip, pace, rearrange],
  )
  const timed = new Set(trip.items.flatMap((i) => (i.time ? [i.id] : [])))
  const dayOf = new Map(trip.items.map((i) => [i.id, i.dayIndex]))
  const moved = plan.days.flatMap((d) => d.stops.filter((s) => s.isNew)).length
  const planned = new Set(plan.days.flatMap((d) => d.stops.map((s) => s.id)))
  const unsure = trip.items.filter((i) => planned.has(i.id) && hasHours(i) && !i.hours?.checkedOn).length
  const hasIdeas = trip.items.some((i) => i.dayIndex === null)

  return (
    <div className="fields plan-days">
      <div>
        <h2>Plan my days</h2>
        <p className="form-note">Puts your ideas on days, close ones together and each day near the last, with time for travel and meals. Times are estimates, except the fixed ones.</p>
      </div>
      {trip.endDate < today() && (
        <p className="form-note is-warning">
          These dates are in the past ({trip.startDate.slice(0, 4)}). If you meant another year, change it with “Edit trip”.
        </p>
      )}
      <label>
        Pace
        <select value={pace} onChange={(e) => setPace(e.target.value as Pace)}>
          {Object.entries(PACES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="check">
        <input type="checkbox" checked={rearrange} onChange={(e) => setRearrange(e.target.checked)} />
        Also rearrange stops already on days. Those with a time stay put.
      </label>

      <div role="status">
        {plan.changes.length === 0 && (
          <p>
            {!hasIdeas && !rearrange
              ? 'There is nothing in Ideas to place. Add places there first, or rearrange the stops you have.'
              : 'Nothing to change with these choices.'}
          </p>
        )}
      </div>

      {plan.changes.length > 0 && plan.days.map((day) => (
        <section key={day.dayIndex} className="plan-day" style={{ '--day': dayColor(day.dayIndex) } as CSSProperties} aria-label={dayLabels[day.dayIndex]}>
          <h3>{dayLabels[day.dayIndex]}</h3>
          {day.farFromLast !== null && (
            <p className="form-note">Starts about {Math.round(day.farFromLast / 10) * 10} km from where the day before ends. Allow time to get there.</p>
          )}
          {day.travel > 0 && <p className="form-note">About {formatMinutes(day.travel)} of travel</p>}
          {day.farFromStay && (
            <p className="form-note is-warning">Far from where you sleep. A stay closer by would help.</p>
          )}
          {day.toNextStay !== null && (
            <p className="form-note">Your next stay is about {Math.round(day.toNextStay / 10) * 10} km from the last stop. Allow time to get there.</p>
          )}
          {day.tooFull && (
            <p className="form-note is-warning">
              More than fits in one day.{!rearrange && ' Tick “Also rearrange” above to spread it out.'}
            </p>
          )}
          <ol>
            {day.stops.map((stop) => (
              <li key={stop.id} className={stop.isNew ? 'is-new' : undefined}>
                <time>{stop.start < 24 * 60 ? clockText(stop.start) : 'Late'}</time>
                <span>{stop.title}</span>
                {stop.isNew && <small>{dayOf.get(stop.id) === null ? 'From Ideas' : 'Moved'}</small>}
                {!stop.isNew && timed.has(stop.id) && <small>Fixed time</small>}
                {stop.overlaps && <span className="stop-warning">Overlaps {stop.overlaps}. Change its time in the plan.</span>}
              </li>
            ))}
          </ol>
        </section>
      ))}

      {plan.left.length > 0 && (
        <section className="plan-left" aria-label="Stays in Ideas">
          <h3>Stays in Ideas</h3>
          <ul>
            {plan.left.map((item) => <li key={item.id}><span>{item.title}</span><small>{item.reason}</small></li>)}
          </ul>
        </section>
      )}
      {unsure > 0 && (
        <p className="form-note">
          {unsure === 1 ? '1 stop has' : `${unsure} stops have`} no confirmed opening hours, so check them before you go.
        </p>
      )}
      <div className="actions">
        <button type="button" className="button quiet" onClick={onClose}>Cancel</button>
        <button type="button" className="button primary" disabled={plan.changes.length === 0} onClick={() => onApply(plan.changes, moved)}>
          Use this plan
        </button>
      </div>
    </div>
  )
}
