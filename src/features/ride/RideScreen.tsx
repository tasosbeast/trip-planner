import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router'
import { dayColor } from '../../lib/dayColors'
import { formatMinutes } from '../../lib/travelTime'
import type { Trip } from '../../lib/types'
import { transitFor } from '../../services/transit'
import { itemsForDay } from '../plan/groupItems'
import { directionsUrl, TRAVEL_LABELS, TravelIcon } from '../plan/travel'
import { useLegs } from '../plan/useLegs'
import { useScreenOn } from '../walk/useWalk'
import { findPlace, WalkTo, type Place } from '../walk/WalkScreen'
import { WalkMap } from '../walk/WalkMap'
import { rideNow, type Ride } from './ride'
import { useRide, type Problem, type Stage } from './useRide'

const clock = (at: number) => { const d = new Date(at); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
const lower = (text: string) => text.toLowerCase()
const nameOf = ({ part }: Ride) => `${TRAVEL_LABELS[part.mode]}${part.name ? ` ${part.name}` : ''}`
const inText = ({ part }: Ride) => `${lower(TRAVEL_LABELS[part.mode])}${part.name ? ` ${part.name}` : ''}`
const GONE_MS = 2 * 60_000

/** The time, often enough to count stops by it. */
function useTick(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const update = () => setNow(Date.now())
    const timer = setInterval(update, 3_000)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return now
}

export function RideScreen({ trip, placeId }: { trip: Trip; placeId: string }) {
  const place = findPlace(trip, placeId)
  const back = `/trips/${trip.id}/today`
  return place ? <RideTo key={placeId} {...{ trip, placeId, place, back }} /> : <Navigate to={back} replace />
}

/** By bus, metro, tram, train or ferry to one place: to the stop, on board, and from the stop. */
function RideTo({ trip, placeId, place, back }: { trip: Trip; placeId: string; place: Place; back: string }) {
  const { title, day, coords: { lat, lng } } = place
  const to = useMemo(() => ({ lat, lng }), [lat, lng])
  const items = useMemo(() => itemsForDay(trip.items, day), [trip.items, day])
  const leg = useLegs(items, trip.bookings, trip.startDate).find((l) => l.id === placeId || l.departure?.booking.id === placeId)
  const mode = transitFor(leg?.mode ?? null, to, to)
  const ride = useRide(placeId, to, mode, leg?.route ?? null)
  const { stage, problem, end } = ride

  if (!mode) return <Navigate to={back} replace />
  const by = lower(TRAVEL_LABELS[mode])

  if (!stage) {
    const google = <a className="button quiet" href={directionsUrl(null, to, mode)} target="_blank" rel="noreferrer">Google Maps</a>
    const planned = ride.hasPlan && <button type="button" className="button primary" onClick={ride.usePlan}>Use the one in the plan</button>
    const retry = <button type="button" className={`button ${ride.hasPlan ? 'quiet' : 'primary'}`} onClick={ride.again}>Try again</button>
    const text: Record<Problem, [title: string, text: string]> = {
      blocked: ['Your location is turned off for this site', 'Allow it in the settings of your browser or phone to start from where you are. It is used only while this screen is open.'],
      lost: ['Your position cannot be found', 'Go where you can see the sky and try again.'],
      far: [`${title} is too far for a ${by} around town`, 'Look at your tickets, or at Google Maps.'],
      none: [`No ${by} was found from here right now`, 'Its timetable may not be known, or it may not run at this hour.'],
      failed: ['The timetables are not answering', 'Check your connection, or try again in a minute.'],
    }
    return (
      <Frame day={day} back={back} onEnd={end} map={<WalkMap to={to} title={title} color={dayColor(day)} here={null} route={null} progress={null} follow={false} onMoved={() => {}} />}>
        <div role="status">
          <h1>{problem ? text[problem][0] : `Finding a ${by} to ${title}`}</h1>
          <p>{problem ? text[problem][1] : 'Allow this site to use your location if your browser asks.'}</p>
          {problem && <div className="today-buttons">{planned}{retry}{google}</div>}
        </div>
      </Frame>
    )
  }

  if (stage.phase === 'end') return <WalkTo key="end" place={place} back={back} onEnd={end} />
  if (stage.phase === 'walk') {
    const [first] = stage.ride.calls
    if (!first) return null
    return (
      <WalkTo
        key={stage.index} place={{ title: first.name, coords: first.coords, day }} back={back} onEnd={end} onThere={ride.atStop} thereLabel="I’m at the stop"
        then={<p>Then {inText(stage.ride)}{stage.ride.part.towards && ` towards ${stage.ride.part.towards}`}{!ride.isPlanned && stage.ride.part.leaves && ` at ${clock(Date.parse(stage.ride.part.leaves))}`}</p>}
      />
    )
  }
  return <Riding key={`${stage.index} ${stage.phase}`} {...{ stage, day, back, ride }} />
}

type RidingProps = { stage: Exclude<Stage, { phase: 'end' }>; day: number; back: string; ride: ReturnType<typeof useRide> }

/** At the stop, and then on board. */
function Riding({ stage: { phase, ride, next: after, boardedAt }, day, back, ride: { fix, isPlanned, getOn, getOff, again, end } }: RidingProps) {
  const now = useTick()
  const [follow, setFollow] = useState(true)
  useScreenOn(true)
  const { part, calls, hasStops, route } = ride
  const last = calls.at(-1)
  const at = rideNow(ride, fix, boardedAt, now)
  const isAboard = phase === 'aboard'
  const isSoon = isAboard && (at.left === 1 || at.isThere)
  // For a phone in the pocket or the hand. iPhones do not do this.
  useEffect(() => { if (isSoon && hasStops && 'vibrate' in navigator) navigator.vibrate([250, 120, 250]) }, [isSoon, hasStops])
  useEffect(() => { if (isAboard && at.isThere && 'vibrate' in navigator) navigator.vibrate([400, 120, 400]) }, [isAboard, at.isThere])
  const stops = useMemo(() => calls.map((c) => c.coords), [calls])
  // Where you are matters on the map only while it is known.
  const here = fix && now - fix.at < 60_000 && fix.accuracy <= 200 ? fix.coords : null
  const leaves = isPlanned || !part.leaves ? null : Date.parse(part.leaves)
  const count = calls.length - 1
  if (!last) return null
  const about = at.isGuess ? 'About ' : ''

  return (
    <Frame
      day={day} back={back} onEnd={end}
      map={<WalkMap to={last.coords} title={last.name} color={dayColor(day)} here={here} route={route} progress={isAboard ? at.progress : { along: 0, off: 0, at: route.line[0] ?? last.coords }} stops={stops} follow={follow && isAboard && !!here} onMoved={() => setFollow(false)} />}
      left={isAboard && (
        <p className="walk-left">
          <strong>{about.toLowerCase()}{formatMinutes(at.minutesLeft)}</strong>
          to {last.name}, there about {clock(now + at.minutesLeft * 60_000)}
        </p>
      )}
      buttons={isAboard && here && <button type="button" className="button quiet" onClick={() => setFollow(!follow)}>{follow ? 'Whole way' : 'Follow me'}</button>}
    >
      <div className="walk-turn">
        <span className="ride-icon"><TravelIcon mode={part.mode} /></span>
        {!isAboard ? (
          <div role="status">
            <p className="walk-metres">{nameOf(ride)}</p>
            <h1>{part.towards ? `Towards ${part.towards}` : `To ${last.name}`}</h1>
          </div>
        ) : (
          <div role="status">
            <p className="walk-metres">{at.isThere ? (at.isGuess ? 'About there' : 'Get off now') : at.left === 1 ? (hasStops ? 'Get off next' : 'Get off at') : `${about}${at.left} stops left`}</p>
            <h1>{at.left === 1 ? last.name : `Next: ${calls[at.next]?.name ?? ''}`}</h1>
          </div>
        )}
      </div>
      {!isAboard && (
        <>
          <p>From {calls[0]?.name}. {hasStops && `${count} ${count === 1 ? 'stop' : 'stops'} `}to {last.name}, about {formatMinutes(part.minutes)}.</p>
          {leaves !== null && now <= leaves + GONE_MS && <p>Leaves at <strong>{clock(leaves)}</strong>{part.isLive ? '.' : ' by the timetable.'}</p>}
          {leaves !== null && now > leaves + GONE_MS && <p className="walk-warning">It should have left at {clock(leaves)}. “New way from here” finds the next one.</p>}
          {isPlanned && <p>From your plan. Look at the stop for when it leaves.</p>}
        </>
      )}
      {isAboard && at.left > 1 && <p>Get off at {last.name}.</p>}
      {isAboard && after && <p>Then {inText(after)} from {after.calls[0]?.name}.</p>}
      {isAboard && at.isAway && <p className="walk-warning" role="status">You seem to be away from this line. If you passed your stop, get off when you can and find a new way.</p>}
      {isAboard && at.isGuess && !at.isAway && <p>Your position is not known here, so this goes by the time. Watch the stops too.</p>}
      <div className="today-buttons">
        {isAboard
          ? <button type="button" className={`button ${isSoon ? 'primary' : 'quiet'}`} onClick={getOff}>I got off</button>
          : <button type="button" className="button primary" onClick={getOn}>I’m on board</button>}
        {(!isAboard || at.isAway) && <button type="button" className="button quiet" onClick={again}>New way from here</button>}
      </div>
    </Frame>
  )
}

type FrameProps = { day: number; back: string; onEnd: () => void; map: ReactNode; left?: ReactNode; buttons?: ReactNode; children: ReactNode }

function Frame({ day, back, onEnd, map, left, buttons, children }: FrameProps) {
  return (
    <main className="walk" style={{ '--day': dayColor(day) } as CSSProperties}>
      <section className="walk-next" aria-label="What to do next">{children}</section>
      {map}
      <div className="walk-bottom">
        {left}
        <div className="walk-buttons">{buttons}<Link className="button quiet" to={back} replace onClick={onEnd}>End</Link></div>
      </div>
    </main>
  )
}
