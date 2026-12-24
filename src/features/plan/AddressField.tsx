import { useId } from 'react'
import type { Place } from '../../services/places'

type Props = {
  value: string
  onType: (text: string) => void
  /** Whether the stop is on the map already. */
  isLocated: boolean
  /** Where it goes when the form is saved. */
  target: Place | null
  choices: Place[]
  onChoose: (place: Place) => void
  status: 'idle' | 'searching' | 'failed' | 'done'
}

const label = ({ name, address }: Place) => [name, address].filter(Boolean).join(', ')

/** An address that finds its own place on the map. */
export function AddressField({ value, onType, isLocated, target, choices, onChoose, status }: Props) {
  const noteId = useId()
  const others = choices.filter((c) => c.id !== target?.id)
  const note = target ? `On the map at ${label(target)}.`
    : status === 'searching' ? 'Looking for it on the map'
    : status === 'failed' ? 'Place search is not answering. The address can still be saved.'
    : status === 'done' && others.length === 0 ? `Not found on the map.${isLocated ? ' The stop stays where it is.' : ' Try only the street and the city.'}`
    : isLocated ? (others.length > 0 ? 'The stop stays where it is, unless you choose a place below.' : 'On the map.')
    : others.length > 0 ? 'Choose the right place to put it on the map.'
    : 'Not on the map yet. Write an address to find it.'

  return (
    <div className="name-search">
      <label>
        Address
        <input value={value} maxLength={300} autoComplete="off" aria-describedby={noteId} onChange={(e) => onType(e.target.value)} />
      </label>
      <p id={noteId} className="form-note" role="status">{note}</p>
      {others.length > 0 && (
        <ul className="place-results" aria-label={target ? 'Other places' : 'Places found'}>
          {others.slice(0, 4).map((place) => (
            <li key={place.id}>
              <button type="button" onClick={() => onChoose(place)}>
                <span>{place.name}</span>
                {place.address && <small>{place.address}</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
