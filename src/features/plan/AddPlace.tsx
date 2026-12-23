import { useState, type Ref } from 'react'
import type { Coords } from '../../lib/types'
import type { Place } from '../../services/places'
import { usePlaceSearch } from '../../services/usePlaceSearch'
import { newItem } from './planOps'
import type { PlanItem } from '../../lib/types'

type Props = {
  /** Labels by day index. */
  days: string[]
  target: number | null
  onTarget: (day: number | null) => void
  near: Coords | null
  /** With its number in OpenStreetMap, where it came from the search. */
  onAdd: (item: PlanItem, osmId?: string) => void
  onPin: () => void
  inputRef: Ref<HTMLInputElement>
}

export function AddPlace({ days, target, onTarget, near, onAdd, onPin, inputRef }: Props) {
  const [text, setText] = useState('')
  const typed = text.trim()
  const { places, isError, isFetching } = usePlaceSearch(typed, near)

  function add(place: Place | null) {
    onAdd(newItem({
      title: (place?.name ?? typed).slice(0, 200),
      dayIndex: target,
      ...(place && { type: place.type, coords: place.coords, address: place.address.slice(0, 300) || null }),
    }), place?.id)
    setText('')
  }

  return (
    <div className="add-place" role="search" aria-label="Add a stop">
      <input
        ref={inputRef}
        type="search"
        value={text}
        maxLength={200}
        placeholder="Add a place or an idea"
        aria-label="Add a place or an idea"
        onChange={(e) => setText(e.target.value)}
      />
      <div className="add-options">
        <label>
          Add to
          <select value={target ?? 'ideas'} onChange={(e) => onTarget(e.target.value === 'ideas' ? null : Number(e.target.value))}>
            <option value="ideas">Ideas</option>
            {days.map((label, i) => <option key={label} value={i}>{label}</option>)}
          </select>
        </label>
        <button type="button" className="link" onClick={onPin}>Pin on the map</button>
      </div>
      {typed && (
        <ul className="place-results">
          {places?.map((place) => (
            <li key={place.id}>
              <button type="button" onClick={() => add(place)}>
                <span>{place.name}</span>
                {place.address && <small>{place.address}</small>}
              </button>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => add(null)}>
              <span>Add “{typed}” without a location</span>
            </button>
          </li>
        </ul>
      )}
      <p className="search-status" role="status">
        {isError
          ? 'Place search is not answering. Add it without a location, or pin it on the map.'
          : isFetching ? 'Searching' : places?.length === 0 ? 'No places found with that name.' : ''}
      </p>
    </div>
  )
}
