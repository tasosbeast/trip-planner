import { useQueries, useQuery } from '@tanstack/react-query'
import { formatKm } from '../../lib/geo'
import type { TravelMode } from '../../lib/types'
import { profileFor } from '../../services/routes'
import { bestJourney, mainMode, retryTimetables, transitFor, type Journey, type TransitMode } from '../../services/transit'
import { JourneySteps } from './JourneySteps'
import { directionsUrl, TRAVEL_LABELS, TravelIcon } from './travel'
import { journeysQuery, legKm, legTime, routeQuery, type Leg } from './useLegs'

type Props = { leg: Leg; onChoose: (mode: TravelMode) => void; onClose: () => void }

const MODES: TravelMode[] = ['walk', 'bike', 'car']
const RIDES: TransitMode[] = ['metro', 'tram', 'train', 'bus', 'ferry']

export function RouteChooser({ leg, onChoose, onClose }: Props) {
  const ways = MODES.flatMap((mode) => {
    const profile = profileFor(mode, leg.from, leg.to)
    return profile ? [{ mode, query: routeQuery(profile, leg.from, leg.to, true) }] : []
  })
  const results = useQueries({ queries: ways.map((w) => w.query) })
  const reachable = transitFor('train', leg.from, leg.to) !== null
  const timetables = useQuery(journeysQuery(leg.from, leg.to, leg.date, reachable))
  const options = timetables.data ?? []
  // One of each kind. A journey that is mostly by bus is not offered again as a metro.
  const found = RIDES.flatMap((mode): { mode: TransitMode; journey: Journey }[] => {
    const journey = bestJourney(options, mode)
    return journey && mainMode(journey) === mode ? [{ mode, journey }] : []
  }).sort((a, b) => a.journey.minutes - b.journey.minutes)
  return (
    <div className="fields">
      <h2>{leg.fromName} to {leg.toName}</h2>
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
      {reachable && (
        <section className="public-transport" aria-labelledby="public-transport">
          <h3 id="public-transport">Public transport</h3>
          <div role="status">
            {/* Without a connection the question waits, and is asked once there is one. */}
            {timetables.isPaused ? <p className="form-note">Timetables need a connection. They appear here once you are online.</p>
              : timetables.isLoading ? <p className="form-note">Looking at the timetables</p>
              : timetables.isError && (
                <p className="form-note">
                  {timetables.isFetching ? 'Looking at the timetables again.' : 'The timetables are not answering.'}{' '}
                  <button type="button" className="link" aria-disabled={timetables.isFetching} onClick={() => {
                    if (timetables.isFetching) return
                    retryTimetables()
                    void timetables.refetch()
                  }}>Try again</button>
                </p>
              )}
            {timetables.data && found.length === 0 && <p className="form-note">No timetables found for this journey.</p>}
          </div>
          <ul className="route-list">
            {found.map(({ mode, journey }) => (
              <li key={mode}>
                <button type="button" className="route-pick" aria-pressed={leg.mode === mode} onClick={() => onChoose(mode)}>
                  <TravelIcon mode={mode} />
                  <span>{TRAVEL_LABELS[mode]}</span>
                  <strong>{legTime({ ...leg, route: journey }, mode).label}</strong>
                  <small>{formatKm(journey.km)}</small>
                </button>
                <JourneySteps parts={journey.parts} name={`${leg.toName} by ${TRAVEL_LABELS[mode].toLowerCase()}`} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="form-note">
        Driving takes longer in traffic, which is not counted here. Public transport is a typical daytime journey. For your exact time, look at{' '}
        <a href={directionsUrl(leg.from, leg.to, 'bus')} target="_blank" rel="noreferrer">Google Maps</a>.
      </p>
      <div className="actions"><button type="button" className="button quiet" onClick={onClose}>Close</button></div>
    </div>
  )
}
