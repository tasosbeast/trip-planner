import { useQueries } from '@tanstack/react-query'
import { formatKm } from '../../lib/geo'
import type { TravelMode } from '../../lib/types'
import { profileFor } from '../../services/routes'
import { directionsUrl, TRAVEL_LABELS, TravelIcon } from './travel'
import { legKm, legTime, routeQuery, type Leg } from './useLegs'

type Props = { leg: Leg; from: string; to: string; onChoose: (mode: TravelMode) => void; onClose: () => void }

const MODES: TravelMode[] = ['walk', 'bike', 'car']

export function RouteChooser({ leg, from, to, onChoose, onClose }: Props) {
  const ways = MODES.flatMap((mode) => {
    const profile = profileFor(mode, leg.from, leg.to)
    return profile ? [{ mode, query: routeQuery(profile, leg.from, leg.to, true) }] : []
  })
  const results = useQueries({ queries: ways.map((w) => w.query) })
  return (
    <div className="fields">
      <h2>{from} to {to}</h2>
      {ways.length === 0 && <p className="form-note">This is too far to go by road.</p>}
      <ul className="route-list">
        {ways.map(({ mode }, i) => {
          const way = { ...leg, route: results[i]?.data ?? null }
          return (
            <li key={mode}>
              <button type="button" className="route-pick" aria-pressed={leg.mode === mode} onClick={() => onChoose(mode)}>
                <TravelIcon mode={mode} />
                <span>{TRAVEL_LABELS[mode]}</span>
                <strong>{legTime(way, mode).label}</strong>
                <small>{formatKm(legKm(way))}</small>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="form-note">
        Driving times leave out traffic. For that, and for public transport, look at{' '}
        <a href={directionsUrl(leg.from, leg.to, 'bus')} target="_blank" rel="noreferrer">Google Maps</a>.
      </p>
      <div className="actions"><button type="button" className="button quiet" onClick={onClose}>Close</button></div>
    </div>
  )
}
