import { queryOptions, useQueries, type UseQueryResult } from '@tanstack/react-query'
import { useMemo } from 'react'
import { distanceKm } from '../../lib/geo'
import { formatMinutes, routeMinutes, travelMinutes } from '../../lib/travelTime'
import type { Coords, PlanItem, TravelMode } from '../../lib/types'
import { fetchRoute, profileFor, type Profile, type Route } from '../../services/routes'
import { itemsForDay } from './groupItems'

/** The way to a stop from the one before it that day. */
export type Leg = {
  /** Of the stop it leads to. */
  id: string
  day: number
  from: Coords
  to: Coords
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

export function tripLegs(items: PlanItem[]): Omit<Leg, 'route'>[] {
  const days = [...new Set(items.flatMap((i) => (i.dayIndex === null ? [] : [i.dayIndex])))]
  return days.flatMap((day) => {
    const stops = itemsForDay(items, day).flatMap(({ id, coords, travelMode }) => (coords ? [{ id, coords, travelMode }] : []))
    return stops.flatMap((to, i) => {
      const from = stops[i - 1]
      return from ? [{ id: to.id, day, from: from.coords, to: to.coords, mode: to.travelMode }] : []
    })
  })
}

const answers = (results: UseQueryResult<Route | null>[]) => results.map((r) => r.data ?? null)

export function useLegs(items: PlanItem[]): Leg[] {
  const plan = useMemo(() => {
    const legs = tripLegs(items).map((leg) => {
      const profile = profileFor(leg.mode, leg.from, leg.to)
      const query = profile && routeQuery(profile, leg.from, leg.to)
      return { leg, query, key: JSON.stringify(query?.queryKey) }
    })
    const queries = new Map(legs.flatMap(({ key, query }) => (query ? [[key, query] as const] : [])))
    return { legs, keys: [...queries.keys()], queries: [...queries.values()] }
  }, [items])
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
