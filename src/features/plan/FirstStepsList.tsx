import { useId, useState } from 'react'
import { BedDouble, Check, MapPin, Plane } from 'lucide-react'
import { ENOUGH_PLACES, type FirstSteps } from './firstSteps'

const key = (tripId: string) => `first-steps-hidden:${tripId}`

function isHidden(tripId: string) {
  try {
    return localStorage.getItem(key(tripId)) !== null
  } catch {
    return false
  }
}

type Props = { tripId: string; steps: FirstSteps; onTravel: () => void; onStay: () => void; onPlaces: () => void }

/** What to begin a new trip with. Each step opens where it is done, and ticks itself off. */
export function FirstStepsList({ tripId, steps, onTravel, onStay, onPlaces }: Props) {
  const [hidden, setHidden] = useState(() => isHidden(tripId))
  const headingId = useId()
  if (hidden) return null

  const { travel, stay, places, isReady } = steps
  const rows = [
    { icon: Plane, title: 'How you get there', done: travel, open: onTravel, text: travel ? 'Added. Is there a ticket back too?' : 'Add your tickets, also from a PDF' },
    ...(stay === null ? [] : [{ icon: BedDouble, title: 'Where you sleep', done: stay, open: onStay, text: stay ? 'Added. Staying anywhere else?' : 'Add your hotel or apartment' }]),
    {
      icon: MapPin, title: 'What you want to see', done: places >= ENOUGH_PLACES, open: onPlaces,
      text: places >= ENOUGH_PLACES ? 'Added. “Plan my days” can order them.' : places > 0 ? `${places} of ${ENOUGH_PLACES} places to begin with` : 'Add three places to begin with',
    },
  ]
  function hide() {
    try {
      localStorage.setItem(key(tripId), 'yes')
    } catch { /* Then it is hidden until the trip is opened again. */ }
    setHidden(true)
  }

  return (
    <section className="first-steps" aria-labelledby={headingId}>
      <div className="first-steps-top">
        <h2 id={headingId}>{isReady ? 'Ready for your days' : 'Begin your trip'}</h2>
        <button type="button" className="link" aria-label="Hide these steps" onClick={hide}>Hide</button>
      </div>
      {isReady ? <p>Choose “Plan my days” above to put your places on the days, or drag them there from Ideas.</p> : (
        <ul>
          {rows.map(({ icon: Icon, title, done, open, text }) => (
            <li key={title}>
              <button type="button" className={done ? 'is-done' : undefined} onClick={open}>
                <span className="first-steps-sign">{done ? <Check size={18} role="img" aria-label="Done" /> : <Icon size={18} aria-hidden />}</span>
                <span>{title}<small>{text}</small></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
