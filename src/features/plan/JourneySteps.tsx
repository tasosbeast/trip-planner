import type { RidePart } from '../../services/transit'
import { formatMinutes } from '../../lib/travelTime'
import { TRAVEL_LABELS, TravelIcon } from './travel'

/** Which lines to take and where to change. */
export function JourneySteps({ parts, name }: { parts: RidePart[]; name: string }) {
  return (
    <ol className="journey-steps" aria-label={`Steps to ${name}`}>
      {parts.map((part, i) => (
        <li key={i}>
          <TravelIcon mode={part.mode} />
          {part.mode === 'walk'
            ? <span>Walk {formatMinutes(part.minutes)}</span>
            : (
              <span>
                <strong>{TRAVEL_LABELS[part.mode]}{part.name && ` ${part.name}`}</strong> from {part.from || 'the stop'} to {part.to || 'the next stop'}
                {part.calls && part.calls.length > 2 ? (
                  <details>
                    <summary>{part.stops} stops, {formatMinutes(part.minutes)}</summary>
                    <ol className="ride-stops" aria-label={`Stops of ${TRAVEL_LABELS[part.mode].toLowerCase()}${part.name ? ` ${part.name}` : ''}`}>
                      {part.calls.map((call, n) => <li key={n}>{call.name}</li>)}
                    </ol>
                  </details>
                ) : <small>{part.stops} {part.stops === 1 ? 'stop' : 'stops'}, {formatMinutes(part.minutes)}</small>}
              </span>
            )}
        </li>
      ))}
    </ol>
  )
}
