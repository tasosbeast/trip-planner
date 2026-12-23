import type { CSSProperties } from 'react'
import { flightArc } from '../../lib/geo'
import type { Overview } from './api'
import dots from './world.svg'

export type WorldTrip = Overview & { color: string; next: boolean }

/** The dotted picture: longitude as it is, latitude stretched a little, from 78° north. */
const place = (lng: number, lat: number): [number, number] => [lng + 180, (78 - lat) * 1.2]
const WIDTH = 360

function arc([fromLng, fromLat, toLng, toLat]: Overview['journeys'][number]) {
  const points = flightArc({ lat: fromLat, lng: fromLng }, { lat: toLat, lng: toLng }, 32).map((p) => place(p.lng, p.lat))
  return points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')
}

/** Decoration: where your trips are and how you get there. The list under it says the same in words. */
export function World({ trips, activeId }: { trips: WorldTrip[]; activeId: string | null }) {
  const inView = trips.find((t) => t.next && t.places.length > 0) ?? trips.findLast((t) => t.places.length > 0)
  const middle = inView ? inView.places.reduce((sum, [lng]) => sum + lng, 0) / inView.places.length : 15
  return (
    <div className="world" aria-hidden="true" style={{ '--middle': (middle + 180) / WIDTH } as CSSProperties}>
      <img src={dots} alt="" />
      <svg viewBox="0 0 360 160.8">
        {trips.map((trip) => (
          <g
            key={trip.tripId}
            className={[trip.next && 'is-next', activeId && (activeId === trip.tripId ? 'is-active' : 'is-quiet')].filter(Boolean).join(' ')}
            style={{ '--day': trip.color } as CSSProperties}
          >
            {trip.journeys.map((journey) => {
              const path = arc(journey)
              // A flight over the date line leaves on one side and arrives on the other.
              return [0, -WIDTH, WIDTH].map((shift) => (
                <path key={`${journey.join()}${shift}`} d={path} pathLength={1} transform={`translate(${shift})`} />
              ))
            })}
            {trip.places.map(([lng, lat]) => {
              const [x, y] = place(lng, lat)
              return <g key={`${lng},${lat}`}><circle className="glow" cx={x} cy={y} r={3.2} /><circle cx={x} cy={y} r={0.9} /></g>
            })}
          </g>
        ))}
      </svg>
    </div>
  )
}
