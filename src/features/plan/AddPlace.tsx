import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { findGoogleLink } from '../../lib/googleLink'
import type { Coords } from '../../lib/types'
import type { LinkedPlace } from '../../services/googlePlace'
import type { Place } from '../../services/places'
import { useGoogleLink } from '../../services/useGoogleLink'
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
  /** What cannot be searched for. */
  others: ReactNode
  inputRef: Ref<HTMLInputElement>
}

export function AddPlace({ days, target, onTarget, near, onAdd, others, inputRef }: Props) {
  const [text, setText] = useState('')
  /** What belongs to the search lies over the plan, and only while you use it. */
  const [open, setOpen] = useState(false)
  const area = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    // Not on blur, since phones do not move the focus to what you press.
    const onLeave = (event: Event) => { if (!area.current?.contains(event.target as Node)) setOpen(false) }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onLeave)
    document.addEventListener('focusin', onLeave)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onLeave)
      document.removeEventListener('focusin', onLeave)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  const link = findGoogleLink(text)
  const typed = link ? '' : text.trim().slice(0, 200)
  const { places, isError, isFetching } = usePlaceSearch(typed, near)
  const google = useGoogleLink(link, near)
  const linked = google.data?.kind === 'place' ? google.data : null
  const name = linked?.name ?? typed

  function add(place: Place | LinkedPlace | null) {
    const address = place?.address ?? linked?.address
    onAdd(newItem({
      title: (place?.name ?? name).slice(0, 200),
      dayIndex: target,
      ...(address !== undefined && { address: address.slice(0, 300) || null }),
      ...(place && { type: place.type, coords: place.coords }),
    }), (place && ('osmId' in place ? place.osmId : place.id)) ?? undefined)
    setText('')
    setOpen(false)
  }

  const linkStatus = google.isError ? 'That link could not be opened. Try again, or type the name of the place.'
    : google.isFetching ? 'Opening the Google Maps link'
    : google.data?.kind === 'directions' ? 'That link is for directions. In Google Maps, open the place itself and share that.'
    : google.data?.kind === 'unknown' ? 'That link does not lead to one place. In Google Maps, open the place itself and share that.'
    : linked?.isUnsearched ? 'Place search is not answering. Add it without a location, or pin it on the map.'
    : linked?.places.length === 0 ? 'Not found on this map. Add it without a location, or pin it on the map.' : ''

  return (
    <div ref={area} className="add-place" role="search" aria-label="Add a stop">
      <div className="add-row">
        <input
          ref={inputRef}
          type="search"
          value={text}
          maxLength={3000}
          placeholder="Add a place or a link"
          aria-label="Add a place or an idea"
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => { setText(e.target.value); setOpen(true) }}
        />
        {others}
      </div>
      <div className="add-more" hidden={!open}>
        <label>
          Add to
          <select value={target ?? 'ideas'} onChange={(e) => onTarget(e.target.value === 'ideas' ? null : Number(e.target.value))}>
            <option value="ideas">Ideas</option>
            {days.map((label, i) => <option key={label} value={i}>{label}</option>)}
          </select>
        </label>
        {!text && <p>Search by name, or paste a link from Google Maps.</p>}
        {name && (
          <ul className="place-results">
            {linked?.places.map((place) => (
              <li key={place.key}>
                <button type="button" onClick={() => add(place)}>
                  <span>{place.name}</span>
                  <small>{place.where}</small>
                </button>
              </li>
            ))}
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
                <span>Add “{name}” without a location</span>
              </button>
            </li>
          </ul>
        )}
        <p className="search-status" role="status">
          {link ? linkStatus : isError
            ? 'Place search is not answering. Add it without a location, or pin it on the map.'
            : isFetching ? 'Searching' : places?.length === 0 ? 'No places found with that name.' : ''}
        </p>
      </div>
    </div>
  )
}
