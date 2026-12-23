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
                <small>{part.stops} {part.stops === 1 ? 'stop' : 'stops'}, {formatMinutes(part.minutes)}</small>
              </span>
            )}
        </li>
      ))}
    </ol>
  )
}
