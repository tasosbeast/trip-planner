import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { airportLabel, loadAirports, searchAirports } from '../../lib/airports'
import type { Coords } from '../../lib/types'
import { usePlaceSearch } from '../../services/usePlaceSearch'

export type Choice = { id: string; name: string; detail: string; coords: Coords }

type Props = {
  label: string
  value: string
  /** Airports come from the app's own list, anything else from the place search. */
  airports?: boolean
  near: Coords | null
  autoFocus?: boolean
  onType: (text: string) => void
  onChoose: (choice: Choice) => void
}

export function PlaceField({ label, value, airports = false, near, autoFocus, onType, onChoose }: Props) {
  const [query, setQuery] = useState('')
  const search = usePlaceSearch(airports ? '' : query, near)
  const list = useQuery({ queryKey: ['airports'], queryFn: loadAirports, enabled: airports, staleTime: Infinity })
  const choices: Choice[] = airports
    ? searchAirports(list.data ?? [], query).map((a) => ({ id: a.code, name: airportLabel(a), detail: `${a.name}, ${a.country}`, coords: a.coords }))
    : (search.places ?? []).map((p) => ({ id: p.id, name: p.name, detail: p.address, coords: p.coords }))

  return (
    <div className="name-search">
      <label>
        {label}
        <input
          value={value}
          maxLength={200}
          autoFocus={autoFocus}
          autoComplete="off"
          onChange={(e) => {
            onType(e.target.value)
            setQuery(e.target.value.trim())
          }}
        />
      </label>
      {query && choices.length > 0 && (
        <ul className="place-results" aria-label={`${label}: found`}>
          {choices.map((choice) => (
            <li key={choice.id}>
              <button type="button" onClick={() => { onChoose(choice); setQuery('') }}>
                <span>{choice.name}</span>
                {choice.detail && <small>{choice.detail}</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {query && search.isError && <p className="form-note" role="status">Place search is not answering. You can still save the name.</p>}
    </div>
  )
}
