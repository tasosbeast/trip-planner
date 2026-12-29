import { Link } from 'react-router'
import { CONTACT_URL } from '../../lib/contact'
import type { CSSProperties } from 'react'
import { dayColor } from '../../lib/dayColors'
import map from './night-map.webp'

type Point = [number, number]
/** Four days in Lisbon, placed on the picture where the text and the form leave room. */
const DAYS: { stops: Point[]; walks: number[] }[] = [
  { stops: [[1150, 140], [1041, 308], [1105, 455], [1180, 606]], walks: [1] },
  { stops: [[130, 1125], [430, 1085], [705, 1165], [880, 1130], [1000, 1070]], walks: [2] },
  { stops: [[1180, 606], [1296, 862], [1190, 1000], [1085, 1120]], walks: [1] },
  { stops: [[95, 215], [430, 168], [735, 120], [905, 190], [1041, 308]], walks: [2] },
]

/** Decoration behind the sign-in page: the app's own map, with each day drawing itself once. */
export function NightMap() {
  return (
    <>
      <div className="night-map" aria-hidden="true">
        <img src={map} alt="" />
        <svg viewBox="0 0 2000 1250" preserveAspectRatio="xMidYMid slice">
          {DAYS.map(({ stops, walks }, day) => (
            <g key={day} style={{ '--day': dayColor(day) } as CSSProperties}>
              {stops.slice(1).map(([x, y], i) => {
                const [fromX, fromY] = stops[i] ?? [x, y]
                const line = { x1: fromX, y1: fromY, x2: x, y2: y, style: { '--step': day * 2 + i } as CSSProperties }
                return (
                  <g key={i}>
                    <line {...line} className="night-glow" pathLength={1} />
                    <line {...line} className={walks.includes(i) ? 'night-walk' : 'night-ride'} pathLength={walks.includes(i) ? undefined : 1} />
                  </g>
                )
              })}
              {stops.map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r={7} style={{ '--step': day * 2 + i } as CSSProperties} />)}
            </g>
          ))}
        </svg>
      </div>
      <p className="night-credit">
        Map: OpenFreeMap <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">© OpenMapTiles</a>{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>{' '}
        <Link to="/privacy">Privacy</Link>{' '}
        <a href={CONTACT_URL} target="_blank" rel="noreferrer">Contact</a>
      </p>
    </>
  )
}
