import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { distanceKm, formatKm } from '../../lib/geo'
import { findGoogleLink } from '../../lib/googleLink'
import type { Coords, Meal, PlanItem } from '../../lib/types'
import { nearbyFood, outage } from '../../services/places'
import { PlaceField } from '../bookings/PlaceField'
import { placeUrl } from './travel'

export type FoodChoice = { title: string; address: string | null; coords: Coords | null; /** Its number in OpenStreetMap. */ osmId?: string }

type Props = {
  meal: Meal
  dayTitle: string
  /** Where you will be around then. */
  near: { title: string; coords: Coords } | null
  /** Food places still in Ideas. */
  ideas: PlanItem[]
  time: string | null
  onAdd: (place: FoodChoice) => void
  onUseIdea: (id: string) => void
  onClose: () => void
}

export function MealFinder({ meal, dayTitle, near, ideas, time, onAdd, onUseIdea, onClose }: Props) {
  const [name, setName] = useState('')
  // About 100 m precision, which is close enough to walk from.
  const at = near && { lat: Number(near.coords.lat.toFixed(3)), lng: Number(near.coords.lng.toFixed(3)) }
  const { data, isError, isLoading, isPaused, refetch } = useQuery({
    queryKey: ['nearby-food', at],
    queryFn: ({ signal }) => (at ? nearbyFood(at, signal) : []),
    enabled: at !== null,
    staleTime: Infinity,
    retry: false,
  })
  const away = (coords: Coords | null) => (near && coords ? distanceKm(near.coords, coords) : null)
  const places = (data ?? []).map((p) => ({ ...p, km: away(p.coords) ?? 0 })).sort((a, b) => a.km - b.km)

  return (
    <div className="fields meal-finder">
      <h2>{meal === 'lunch' ? 'Lunch' : 'Dinner'} on {dayTitle}</h2>
      <p className="form-note">{time ? `It is added at ${time}, or later if it takes longer to get there. You can change that afterwards.` : 'There is no time left on this day, so it is added without a time.'}</p>

      {ideas.length > 0 && (
        <section aria-labelledby="food-ideas">
          <h3 id="food-ideas">From your ideas</h3>
          <ul className="food-list">
            {ideas.map((idea) => {
              const km = away(idea.coords)
              return (
                <li key={idea.id}>
                  <button type="button" className="food-pick" onClick={() => onUseIdea(idea.id)}>
                    <span>{idea.title}</span>
                    {km !== null && <small>{formatKm(km)} away</small>}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {near && (
        <section aria-labelledby="food-near">
          <h3 id="food-near">Near {near.title}</h3>
          <div role="status">
            {isPaused && <p className="form-note">Nearby places need a connection. You can type a name below.</p>}
            {isLoading && <p className="form-note">Looking nearby</p>}
            {data?.length === 0 && <p className="form-note">Nothing found within walking distance. Search by name below.</p>}
            {isError && !isPaused && (
              <p className="form-note">
                Nearby places are not loading. <button type="button" className="link" onClick={() => {
                  // After a failure the search is left alone for a while, unless you ask yourself.
                  outage.until = 0
                  void refetch()
                }}>Try again</button>, or type a name below.
              </p>
            )}
          </div>
          <ul className="food-list">
            {places.map((place) => (
              <li key={place.id}>
                <button
                  type="button"
                  className="food-pick"
                  onClick={() => onAdd({ title: place.name.slice(0, 200), address: place.address.slice(0, 300) || null, coords: place.coords, osmId: place.id })}
                >
                  <span>{place.name}</span>
                  <small>{formatKm(place.km)} away{place.address && `, ${place.address}`}</small>
                </button>
                <a href={placeUrl(place.name, place.address)} target="_blank" rel="noreferrer" aria-label={`Reviews of ${place.name}`}>Reviews</a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div>
        <PlaceField
          label="Somewhere else"
          value={name}
          near={near?.coords ?? null}
          onType={setName}
          onChoose={(c) => onAdd({ title: c.name.slice(0, 200), address: c.detail.slice(0, 300) || null, coords: c.coords, ...(c.osmId && { osmId: c.osmId }) })}
        />
        {name.trim() && !findGoogleLink(name) && (
          <button type="button" className="link add-by-name" onClick={() => onAdd({ title: name.trim().slice(0, 200), address: null, coords: null })}>
            Add “{name.trim()}” without a location
          </button>
        )}
      </div>
      <div className="actions"><button type="button" className="button quiet" onClick={onClose}>Close</button></div>
    </div>
  )
}
