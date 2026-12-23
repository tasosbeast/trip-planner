import { queryOptions, useQueries, type UseQueryResult } from '@tanstack/react-query'
import { useMemo } from 'react'
import { addDays } from '../../lib/dates'
import { distanceKm } from '../../lib/geo'
import { formatMinutes, routeMinutes, travelMinutes } from '../../lib/travelTime'
import type { Booking, Coords, PlanItem, TravelMode } from '../../lib/types'
import { fetchRoute, profileFor, type Profile, type Route } from '../../services/routes'
import { itemsForDay } from './groupItems'
import { terminals, type Terminal } from './transfers'

/** The way to a stop from the one before it that day, or between a stop and the airport. */
export type Leg = {
  /** Of the stop it leads to, or made from the booking it leads to. */
  id: string
  day: number
  from: Coords
  to: Coords
  fromName: string
  toName: string
  /** Where you land, on the way to a day's first stop. */
  arrival?: Terminal
  /** Where you leave from, on the way from its last. */
  departure?: Terminal
  mode: TravelMode | null
  /** Along the roads. Missing while it loads, and for journeys that do not follow roads. */
  route: Route | null
}

/** To about a metre, so the same journey is not asked for twice. */
const rounded = ({ lat, lng }: Coords) => ({ lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) })

export function routeQuery(profile: Profile, from: Coords, to: Coords, urgent = false) {
  const [start, end] = [rounded(from), rounded(to)]
  return queryOptions({
    queryKey: ['route', profile, start.lng, start.lat, end.lng, end.lat],
    queryFn: ({ signal }) => fetchRoute(profile, start, end, signal, urgent),
    staleTime: Infinity,
    retry: false,
    refetchInterval: ({ state }) => (state.status === 'error' ? 90_000 : false),
  })
}

/** A way to a first stop that was meant for the stop before it, back when there was one. */
const FARTHEST_WALK_FROM_LANDING_KM = 10

export function tripLegs(items: PlanItem[], bookings: Booking[], tripStart: string): Omit<Leg, 'route'>[] {
  const days = [...new Set(items.flatMap((i) => (i.dayIndex === null ? [] : [i.dayIndex])))]
  return days.flatMap((day) => {
    const dayItems = itemsForDay(items, day)
    const stops = dayItems.flatMap(({ id, title, coords, travelMode }) => (coords ? [{ id, title, coords, travelMode }] : []))
    const { arrival, departure } = terminals(dayItems, bookings, addDays(tripStart, day))
    const legs = stops.flatMap((to, i): Omit<Leg, 'route'>[] => {
      const from = stops[i - 1]
      const leg = { id: to.id, day, to: to.coords, toName: to.title, mode: to.travelMode }
      if (from) return [{ ...leg, from: from.coords, fromName: from.title }]
      if (!arrival) return []
      const leftover = to.travelMode === 'plane' || (to.travelMode === 'walk' && distanceKm(arrival.coords, to.coords) > FARTHEST_WALK_FROM_LANDING_KM)
      return [{ ...leg, from: arrival.coords, fromName: arrival.name, arrival, mode: leftover ? null : to.travelMode }]
    })
    const last = stops.at(-1)
    if (last && departure) {
      // Bookings kept on the device from before have no transferMode at all.
      const mode = departure.booking.transferMode ?? null
      legs.push({ id: `to:${departure.booking.id}`, day, from: last.coords, fromName: last.title, to: departure.coords, toName: departure.name, mode, departure })
    }
    return legs
  })
}

const answers = (results: UseQueryResult<Route | null>[]) => results.map((r) => r.data ?? null)

export function useLegs(items: PlanItem[], bookings: Booking[], tripStart: string): Leg[] {
  const plan = useMemo(() => {
    const legs = tripLegs(items, bookings, tripStart).map((leg) => {
      const profile = profileFor(leg.mode, leg.from, leg.to)
      const query = profile && routeQuery(profile, leg.from, leg.to)
      return { leg, query, key: JSON.stringify(query?.queryKey) }
    })
    const queries = new Map(legs.flatMap(({ key, query }) => (query ? [[key, query] as const] : [])))
    return { legs, keys: [...queries.keys()], queries: [...queries.values()] }
  }, [items, bookings, tripStart])
  const routes = useQueries({ queries: plan.queries, combine: answers })
  return useMemo(
    () => plan.legs.map(({ leg, key }) => ({ ...leg, route: routes[plan.keys.indexOf(key)] ?? null })),
    [plan, routes],
  )
}

export const legKm = ({ from, to, route }: Pick<Leg, 'from' | 'to' | 'route'>) => route?.km ?? distanceKm(from, to)

/** How long it takes, and how sure that is: roads are measured, traffic is not known. */
export function legTime({ from, to, route }: Pick<Leg, 'from' | 'to' | 'route'>, mode: TravelMode) {
  const minutes = route ? routeMinutes(route.minutes, mode) : travelMinutes(distanceKm(from, to), mode)
  const time = formatMinutes(minutes)
  if (!route) return { minutes, label: `about ${time}`, note: 'Estimated from the distance, including usual waiting time' }
  return mode === 'car' || mode === 'taxi'
    ? { minutes, label: `from ${time}`, note: 'Along the roads, without traffic' }
    : { minutes, label: time, note: 'Along the roads' }
}
