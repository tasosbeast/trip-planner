import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { findGoogleLink } from '../../lib/googleLink'
import type { Coords } from '../../lib/types'
import type { LinkedPlace } from '../../services/googlePlace'
import type { Place } from '../../services/places'
import { linkStatus, useGoogleLink } from '../../services/useGoogleLink'
import { usePlaceSearch } from '../../services/usePlaceSearch'
import { alreadyText } from './already'
import { newItem } from './planOps'
import type { PlanItem } from '../../lib/types'

type Props = {
  /** Labels by day index. */
  days: string[]
  /** What is in the trip, to say when a place is there already. */
  items: PlanItem[]
  target: number | null
  onTarget: (day: number | null) => void
  near: Coords | null
  /** With its number in OpenStreetMap, where it came from the search. */
  onAdd: (item: PlanItem, osmId?: string) => void
  /** What cannot be searched for. */
  others?: ReactNode
  inputRef?: Ref<HTMLInputElement>
  /** Opened inside a day or the ideas, whose name this is, to add one stop there. */
  within?: string
  /** Closes the one inside a day. byKey says that the focus has to go somewhere. */
  onDone?: (byKey: boolean) => void
}

export function AddPlace({ days, items, target, onTarget, near, onAdd, others, inputRef, within, onDone }: Props) {
  const [text, setText] = useState('')
  /** What belongs to the search lies over the plan, and only while you use it. */
  const [open, setOpen] = useState(within !== undefined)
  const area = useRef<HTMLDivElement>(null)
  const done = useRef(onDone)
  useEffect(() => { done.current = onDone }, [onDone])
  useEffect(() => {
    // With room below it for the answers. Where you pressed stays in sight.
    if (within !== undefined) area.current?.scrollIntoView?.({ block: 'nearest' })
  }, [within])
  const isEmpty = !text.trim()
  useEffect(() => {
    if (within === undefined) return
    const leave = (event: Event) => {
      const at = event.target as Node
      // The button that opened this is gone by now.
      if (!at.isConnected || area.current?.contains(at)) return
      setOpen(false)
      // What you wrote is not thrown away.
      if (isEmpty) done.current?.(false)
    }
    // After the press is over, since what is below moves up.
    const onKeyUp = (event: KeyboardEvent) => { if (event.key === 'Tab') leave(event) }
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') done.current?.(true) }
    document.addEventListener('click', leave)
    document.addEventListener('keyup', onKeyUp)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('click', leave)
      document.removeEventListener('keyup', onKeyUp)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [within, isEmpty])
  useEffect(() => {
    if (!open || within !== undefined) return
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
  }, [open, within])
  const link = findGoogleLink(text)
  const typed = link ? '' : text.trim().slice(0, 200)
  const { places, isError, isOffline, isWaiting, isSlow } = usePlaceSearch(typed, near)
  const google = useGoogleLink(link, near)
  const linked = google.data?.kind === 'place' ? google.data : null
  const name = linked?.name ?? typed
  const hasResults = (linked?.places ?? places ?? []).length > 0

  const already = (place: Place | LinkedPlace) => {
    const text = alreadyText(place, items, days)
    return text && <small className="already">{text}</small>
  }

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
    onDone?.(false)
  }

  return (
    <div ref={area} className={`add-place${within === undefined ? '' : ' is-within'}`} role="search" aria-label={within === undefined ? 'Add a stop' : `Add a stop to ${within}`}>
      <div className="add-row">
        <input
          ref={inputRef}
          autoFocus={within !== undefined}
          type="search"
          value={text}
          maxLength={3000}
          placeholder="Add a place or a link"
          aria-label={within === undefined ? 'Add a place or an idea' : `Add a place to ${within}`}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => { setText(e.target.value); setOpen(true) }}
        />
        {others}
      </div>
      <div className="add-more" hidden={!open}>
        {within === undefined && <label>
          Add to
          <select value={target ?? 'ideas'} onChange={(e) => onTarget(e.target.value === 'ideas' ? null : Number(e.target.value))}>
            <option value="ideas">Ideas</option>
            {days.map((label, i) => <option key={label} value={i}>{label}</option>)}
          </select>
        </label>}
        {!text && <p>Search by name, or paste a link from Google Maps.</p>}
        {hasResults && (
          <ul className="place-results">
            {linked?.places.map((place) => (
              <li key={place.key}>
                <button type="button" onClick={() => add(place)}>
                  <span>{place.name}</span>
                  <small>{place.where}</small>
                  {already(place)}
                </button>
              </li>
            ))}
            {places?.map((place) => (
              <li key={place.id}>
                <button type="button" onClick={() => add(place)}>
                  <span>{place.name}</span>
                  {place.address && <small>{place.address}</small>}
                  {already(place)}
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className={`search-status${isWaiting && !hasResults ? ' is-searching' : ''}`} role="status">
          {link ? linkStatus(google, 'Add it without a location, or pin it on the map.') : isOffline
            ? 'Place search needs a connection.' : isError
            ? 'Place search is not answering. Add it without a location, or pin it on the map.'
            : isWaiting ? 'Searching for places…' : places?.length === 0 ? 'No places found with that name.' : ''}
        </p>
        {/* Not while the places are on their way, or it would be taken for the answer. */}
        {name && (!isWaiting || isSlow) && (
          <button type="button" className="add-by-name" onClick={() => add(null)}>Add “{name}” without a location</button>
        )}
      </div>
    </div>
  )
}
