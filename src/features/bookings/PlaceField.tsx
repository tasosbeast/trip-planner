import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { airportLabel, loadAirports, searchAirports } from '../../lib/airports'
import { findGoogleLink } from '../../lib/googleLink'
import type { Coords } from '../../lib/types'
import { linkStatus, useGoogleLink } from '../../services/useGoogleLink'
import { usePlaceSearch } from '../../services/usePlaceSearch'

export type Choice = { id: string; name: string; detail: string; /** Shown instead of the address, when it says how sure the position is. */ where?: string; /** null for a place whose position is not known here. */ coords: Coords | null; osmId: string | null }

type Props = {
  label: string
  value: string
  /** Airports come from the app's own list, anything else from the place search or a Google Maps link. */
  airports?: boolean
  near: Coords | null
  autoFocus?: boolean
  onType: (text: string) => void
  onChoose: (choice: Choice) => void
}

export function PlaceField({ label, value, airports = false, near, autoFocus, onType, onChoose }: Props) {
  const [query, setQuery] = useState('')
  // Read from what is written, so a link that was saved as the name opens too.
  const link = airports ? null : findGoogleLink(value)
  const search = usePlaceSearch(airports || link ? '' : query, near)
  const google = useGoogleLink(link, near)
  const linked = link && google.data?.kind === 'place' ? google.data : null
  const list = useQuery({ queryKey: ['airports'], queryFn: loadAirports, enabled: airports, staleTime: Infinity })
  const choices: Choice[] = airports
    ? searchAirports(list.data ?? [], query).map((a) => ({ id: a.code, name: airportLabel(a), detail: `${a.name}, ${a.country}`, coords: a.coords, osmId: null }))
    : linked ? [
        ...linked.places.map((p) => ({ id: p.key, name: p.name, detail: p.address, where: p.where, coords: p.coords, osmId: p.osmId })),
        ...(linked.places.length === 0 ? [{ id: 'name', name: linked.name, detail: linked.address, coords: null, osmId: null }] : []),
      ]
    : (search.places ?? []).map((p) => ({ id: p.id, name: p.name, detail: p.address, coords: p.coords, osmId: p.id }))

  return (
    <div className="name-search">
      <label>
        {label}
        <input
          value={value}
          maxLength={airports ? 200 : 3000}
          autoFocus={autoFocus}
          autoComplete="off"
          onChange={(e) => {
            onType(e.target.value)
            setQuery(e.target.value.trim())
          }}
        />
      </label>
      {(query || link) && choices.length > 0 && (
        <ul className="place-results" aria-label={`${label}: found`}>
          {choices.map((choice) => (
            <li key={choice.id}>
              <button type="button" onClick={() => { onChoose(choice); setQuery('') }}>
                <span>{choice.name}</span>
                {(choice.where ?? choice.detail) && <small>{choice.where ?? choice.detail}</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="form-note" role="status">
        {link ? linkStatus(google, 'You can still use its name.')
          : query && search.isOffline ? 'Place search needs a connection. You can still save the name.'
          : query && search.isError ? 'Place search is not answering. You can still save the name.'
          : query && search.isWaiting && choices.length === 0 ? 'Searching for places…'
          : query && search.isCurrent && search.places?.length === 0 ? 'Not found with that name. Paste its link from Google Maps instead.' : ''}
      </p>
    </div>
  )
}
