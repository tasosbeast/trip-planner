import { queryOptions, useQueries, type UseQueryResult } from '@tanstack/react-query'
import { useMemo } from 'react'
import { addDays, today } from '../../lib/dates'
import { distanceKm } from '../../lib/geo'
import { formatMinutes, routeMinutes, travelMinutes } from '../../lib/travelTime'
import type { Booking, Coords, PlanItem, TravelMode } from '../../lib/types'
import { fetchRoute, profileFor, type Profile, type Route } from '../../services/routes'
import { dayKind, fetchJourney, fetchJourneys, transitFor, type DayKind, type TransitMode } from '../../services/transit'
import { itemsForDay } from './groupItems'
import { terminals, type Terminal } from './transfers'

/** The way to a stop from the one before it that day, or between a stop and the airport or your bed. */
export type Leg = {
  /** Of the stop it leads to, or made from the booking it leads to. */
  id: string
  day: number
  /** YYYY-MM-DD */
  date: string
  from: Coords
  to: Coords
  fromName: string
  toName: string
  /** Where you land or wake up, on the way to a day's first stop. */
  arrival?: Terminal
  /** Where you leave from or sleep, on the way from its last. */
  departure?: Terminal
  mode: TravelMode | null
  /** Along the roads or lines. Missing while it loads, and where none is known. */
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

/** A typical journey, since timetables are only known some days ahead. */
export function journeyQuery(mode: TransitMode, from: Coords, to: Coords, date: string) {
  const [start, end] = [rounded(from), rounded(to)]
  const kind = dayKind(date)
  return queryOptions({
    queryKey: ['route', mode, start.lng, start.lat, end.lng, end.lat, kind],
    queryFn: ({ signal }): Promise<Route | null> => fetchJourney(mode, start, end, kind, today(), signal),
    // Lines change now and then. A way kept from before the stops were read is asked for once more.
    staleTime: ({ state }) => (state.data?.parts?.some((p) => p.mode !== 'walk' && !p.calls) ? 0 : 30 * 86_400_000),
    retry: false,
    refetchInterval: ({ state }) => (state.status === 'error' ? 90_000 : false),
  })
}

/** Everything there is between two places, to compare. */
export function journeysQuery(from: Coords, to: Coords, date: string, enabled: boolean) {
  const [start, end] = [rounded(from), rounded(to)]
  const kind: DayKind = dayKind(date)
  return queryOptions({
    queryKey: ['journeys', start.lng, start.lat, end.lng, end.lat, kind],
    queryFn: () => fetchJourneys(start, end, kind, today(), true),
    staleTime: Infinity,
    retry: false,
    enabled,
  })
}

/** A way to a first stop that was meant for the stop before it, back when there was one. */
const FARTHEST_WALK_FROM_LANDING_KM = 10

export function tripLegs(items: PlanItem[], bookings: Booking[], tripStart: string): Omit<Leg, 'route'>[] {
  const days = [...new Set(items.flatMap((i) => (i.dayIndex === null ? [] : [i.dayIndex])))]
  return days.flatMap((day) => {
    const dayItems = itemsForDay(items, day)
    const stops = dayItems.flatMap(({ id, title, coords, travelMode }) => (coords ? [{ id, title, coords, travelMode }] : []))
    const date = addDays(tripStart, day)
    const { arrival, departure } = terminals(dayItems, bookings, date)
    const legs = stops.flatMap((to, i): Omit<Leg, 'route'>[] => {
      const from = stops[i - 1]
      const leg = { id: to.id, day, date, to: to.coords, toName: to.title, mode: to.travelMode }
      if (from) return [{ ...leg, from: from.coords, fromName: from.title }]
      if (!arrival) return []
      const leftover = to.travelMode === 'plane' || (to.travelMode === 'walk' && distanceKm(arrival.coords, to.coords) > FARTHEST_WALK_FROM_LANDING_KM)
      return [{ ...leg, from: arrival.coords, fromName: arrival.name, arrival, mode: leftover ? null : to.travelMode }]
    })
    const last = stops.at(-1)
    if (last && departure) {
      // Bookings kept on the device from before have no transferMode at all.
      const mode = departure.booking.transferMode ?? null
      legs.push({ id: `to:${departure.booking.id}`, day, date, from: last.coords, fromName: last.title, to: departure.coords, toName: departure.name, mode, departure })
    }
    return legs
  })
}

const answers = (results: UseQueryResult<Route | null>[]) => results.map((r) => r.data ?? null)

export function useLegs(items: PlanItem[], bookings: Booking[], tripStart: string): Leg[] {
  const plan = useMemo(() => {
    const legs = tripLegs(items, bookings, tripStart).map((leg) => {
      const profile = profileFor(leg.mode, leg.from, leg.to)
      const transit = transitFor(leg.mode, leg.from, leg.to)
      const query = profile ? routeQuery(profile, leg.from, leg.to) : transit && journeyQuery(transit, leg.from, leg.to, leg.date)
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
  if (route?.parts) return { minutes: route.minutes, label: `about ${formatMinutes(route.minutes)}`, note: 'A typical daytime journey from the timetables' }
  const minutes = route ? routeMinutes(route.minutes, mode) : travelMinutes(distanceKm(from, to), mode)
  const time = formatMinutes(minutes)
  if (!route) return { minutes, label: `about ${time}`, note: 'Estimated from the distance, including usual waiting time' }
  return mode === 'car' || mode === 'taxi'
    ? { minutes, label: `from ${time}`, note: 'Along the roads, without traffic' }
    : { minutes, label: time, note: 'Along the roads' }
}
