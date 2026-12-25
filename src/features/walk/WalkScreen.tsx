import {
  ArrowUp, ArrowUpLeft, ArrowUpRight, CornerUpLeft, CornerUpRight, Flag, Ship, Undo2, type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router'
import { dayColor } from '../../lib/dayColors'
import { daysBetween, today } from '../../lib/dates'
import { distanceKm } from '../../lib/geo'
import { timeOf } from '../../lib/hours'
import { formatMinutes } from '../../lib/travelTime'
import type { Trip } from '../../lib/types'
import type { TurnKind } from '../../services/walk'
import { directionsUrl } from '../plan/travel'
import { useNow } from '../today/useNow'
import { formatMetres, minutesLeft, nextTurns, turnText } from './progress'
import { useScreenOn, useWalk } from './useWalk'
import { WalkMap } from './WalkMap'

const ICONS: Record<TurnKind, LucideIcon> = {
  left: CornerUpLeft, right: CornerUpRight, 'slight-left': ArrowUpLeft, 'slight-right': ArrowUpRight,
  'sharp-left': CornerUpLeft, 'sharp-right': CornerUpRight, straight: ArrowUp, back: Undo2, ferry: Ship,
}
/** Closer than this, a distance only distracts. */
const NOW_M = 12

export type Place = { title: string; coords: { lat: number; lng: number }; day: number }

export function findPlace(trip: Trip, id: string): Place | null {
  const item = trip.items.find((i) => i.id === id)
  if (item) return item.coords && { title: item.title, coords: item.coords, day: item.dayIndex ?? 0 }
  const booking = trip.bookings.find((b) => b.id === id)
  const coords = booking?.coords ?? booking?.fromCoords
  if (!booking || !coords) return null
  return { title: booking.coords ? booking.title : booking.from || booking.title, coords, day: Math.max(0, daysBetween(trip.startDate, today())) }
}

export function WalkScreen({ trip, placeId }: { trip: Trip; placeId: string }) {
  const place = findPlace(trip, placeId)
  const back = `/trips/${trip.id}/today`
  return place ? <WalkTo key={placeId} place={place} back={back} /> : <Navigate to={back} replace />
}

type WalkToProps = {
  place: Place
  back: string
  /** You closed it, or are there. */
  onEnd?: () => void
  /** What comes after this walk, when it is a part of a longer way. */
  then?: ReactNode
  /** For such a part: goes on by itself, or when you say so yourself. */
  onThere?: () => void
  thereLabel?: string
}

/** The way to one place, turn by turn, for a phone in the hand. */
export function WalkTo({ place: { title, coords: { lat, lng }, day }, back, onEnd, then, onThere, thereLabel }: WalkToProps) {
  // The same place stays the same object while the trip is refreshed, so the map does not start over.
  const to = useMemo(() => ({ lat, lng }), [lat, lng])
  const { status, fix, route, progress, detour, again } = useWalk(to)
  const [follow, setFollow] = useState(true)
  const now = useNow()
  useScreenOn(status === 'walking')
  useEffect(() => { if (status === 'arrived') onThere?.() }, [status, onThere])

  const google = <a className="button quiet" href={directionsUrl(null, to, 'walk')} target="_blank" rel="noreferrer">Google Maps</a>
  const retry = <button type="button" className="button primary" onClick={again}>Try again</button>
  const awayM = fix ? distanceKm(fix.coords, to) * 1000 : 0
  const left = route && progress && status === 'walking' ? { metres: route.metres - progress.along, minutes: minutesLeft(route, progress.along) } : null

  const messages: Partial<Record<typeof status, { title: string; text?: ReactNode; buttons?: ReactNode }>> = {
    locating: { title: 'Finding where you are', text: 'Allow this site to use your location if your browser asks.' },
    asking: { title: `Finding the way to ${title}` },
    weak: { title: 'Your position is not exact enough yet', text: `It is known to about ${formatMetres(fix?.accuracy ?? 0)}. It gets better outdoors, and phones are better at it than computers.`, buttons: google },
    blocked: { title: 'Your location is turned off for this site', text: 'Allow it in the settings of your browser or phone, then try again. It is used only while this screen is open.', buttons: <>{retry}{google}</> },
    lost: { title: 'Your position cannot be found', text: 'Check that location is on, or go where you can see the sky.', buttons: <>{retry}{google}</> },
    far: { title: `${title} is too far to walk`, text: `It is about ${formatMetres(awayM)} away in a straight line.`, buttons: google },
    none: { title: `No way on foot was found to ${title}`, buttons: <>{google}{retry}</> },
    failed: { title: 'The way could not load', text: `Check your connection, or try again in a minute. ${title} is ${formatMetres(awayM)} away in a straight line.`, buttons: <>{retry}{google}</> },
    arrived: awayM > 60
      ? { title: 'The path ends here', text: `${title} is ${formatMetres(awayM)} away in a straight line.`, buttons: <Link className="button primary" to={back} replace onClick={onEnd}>Back to today</Link> }
      : { title: `You are at ${title}`, buttons: <Link className="button primary" to={back} replace onClick={onEnd}>Back to today</Link> },
  }
  const message = messages[status]

  return (
    <main className="walk" style={{ '--day': dayColor(day) } as CSSProperties}>
      <section className="walk-next" aria-label="What to do next">
        {message ? (
          <div role="status">
            <h1>{message.title}</h1>
            {message.text && <p>{message.text}</p>}
            {message.buttons && <div className="today-buttons">{message.buttons}</div>}
          </div>
        ) : route && progress && <NextTurn {...{ route, along: progress.along, title }} />}
        {detour && (
          <p className="walk-warning" role="status">
            {detour === 'asking' ? 'You left the way. Finding a new one.' : 'You left the way, and a new one could not load. The map still shows the last one.'}
          </p>
        )}
        {then}
        {onThere && <div className="today-buttons"><button type="button" className="button quiet" onClick={onThere}>{thereLabel}</button></div>}
        {status === 'walking' && fix && fix.accuracy > 50 && <p>Your position is known to about {formatMetres(fix.accuracy)}.</p>}
      </section>

      <WalkMap to={to} title={title} color={dayColor(day)} here={fix?.coords ?? null} route={route} progress={progress} follow={follow} onMoved={() => setFollow(false)} />

      {status !== 'arrived' && (
        <div className="walk-bottom">
          {left && (
            <p className="walk-left">
              <strong>{formatMinutes(left.minutes)}</strong>
              {formatMetres(left.metres)}, there about {timeOf((now.getHours() * 60 + now.getMinutes() + left.minutes) % 1440)}
            </p>
          )}
          <div className="walk-buttons">
            {route && <button type="button" className="button quiet" onClick={() => setFollow(!follow)}>{follow ? 'Whole way' : 'Follow me'}</button>}
            <Link className="button quiet" to={back} replace onClick={onEnd}>End</Link>
          </div>
        </div>
      )}
    </main>
  )
}

function NextTurn({ route, along, title }: { route: NonNullable<ReturnType<typeof useWalk>['route']>; along: number; title: string }) {
  const next = nextTurns(route, along)
  const metres = next ? next.metres : route.metres - along
  const Icon = next ? ICONS[next.turn.kind] : Flag
  // On the way to the first turn, the name of the street helps to set off the right way.
  const first = next && next.turn === route.turns[0] && route.startName ? route.startName : null
  return (
    <div className="walk-turn">
      <Icon size={52} strokeWidth={1.75} aria-hidden="true" />
      <p className="walk-metres">{metres < NOW_M ? 'Now' : formatMetres(metres)}</p>
      {/* Read out when the turn changes, and not at every step. */}
      <div role="status">
        <h1>{next ? turnText(next.turn) : `Go on to ${title}`}</h1>
        {next?.then && <p>Then {turnText(next.then).replace(/^./, (c) => c.toLowerCase())}</p>}
        {first && along < 30 && <p>Start along {first}</p>}
      </div>
    </div>
  )
}
