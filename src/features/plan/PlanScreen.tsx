import { useMemo, useState, type ReactNode } from 'react'
import { dayColor } from '../../lib/dayColors'
import { formatDay, tripDays } from '../../lib/dates'
import type { Trip } from '../../lib/types'
import { DayLine } from './DayLine'
import { itemsForDay } from './groupItems'
import { TripMap } from './TripMap'

const VIEWS = [
  { id: 'plan', label: 'Plan' },
  { id: 'map', label: 'Map' },
] as const

export function PlanScreen({ trip, actions }: { trip: Trip; actions?: ReactNode }) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [focusedDay, setFocusedDay] = useState<number | null>(null)
  const [view, setView] = useState<'plan' | 'map'>('plan')
  const days = useMemo(() => tripDays(trip.startDate, trip.endDate), [trip.startDate, trip.endDate])
  const ideas = itemsForDay(trip.items, null)

  function select(id: string) {
    setSelectedId(id)
    const day = trip.items.find((i) => i.id === id)?.dayIndex ?? null
    // Keep the overview unless a different day is in focus, which would hide the stop.
    setFocusedDay((current) => (current === null ? null : day))
  }

  return (
    <main className="plan-screen" data-view={view}>
      <div className="plan-panel">
        <header className="trip-header">
          {actions && <div className="trip-actions">{actions}</div>}
          <h1>{trip.name}</h1>
          <p>
            {formatDay(trip.startDate, { day: 'numeric', month: 'long' })} to{' '}
            {formatDay(trip.endDate, { day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </header>

        {days.map((date, index) => (
          <DayLine
            key={date}
            title={formatDay(date, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')}
            color={dayColor(index)}
            items={itemsForDay(trip.items, index)}
            currency={trip.currency}
            focused={focusedDay === index}
            onFocus={() => setFocusedDay(focusedDay === index ? null : index)}
            selectedId={selectedId}
            onSelect={select}
          />
        ))}

        <DayLine
          title="Ideas"
          items={ideas}
          currency={trip.currency}
          selectedId={selectedId}
          onSelect={select}
        />
      </div>

      <TripMap trip={trip} focusedDay={focusedDay} selectedId={selectedId} onSelect={select} visible={view === 'map'} />

      <div className="view-switch" role="group" aria-label="View">
        {VIEWS.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>
            {label}
          </button>
        ))}
      </div>
    </main>
  )
}
