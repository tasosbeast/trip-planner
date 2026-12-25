import { queryOptions, useQueries, type UseQueryResult } from '@tanstack/react-query'
import { useMemo } from 'react'
import { today } from '../../lib/dates'
import type { Coords, Trip } from '../../lib/types'
import { loadForecast, loadTypical, seasonOf, type Forecast, type Typical } from '../../services/weather'
import { dayAreas, type DayArea } from './tripWeather'

const HOUR = 3_600_000

const forecastQuery = ({ lat, lng }: Coords) => queryOptions({
  queryKey: ['weather', 'forecast', lat, lng],
  queryFn: ({ signal }): Promise<Forecast[]> => loadForecast({ lat, lng }, signal),
  staleTime: 3 * HOUR,
  retry: false,
})
const typicalQuery = ({ lat, lng }: Coords, season: number) => queryOptions({
  queryKey: ['weather', 'typical', lat, lng, season],
  queryFn: ({ signal }): Promise<Typical | null> => loadTypical({ lat, lng }, season, today(), signal),
  staleTime: Infinity,
  retry: false,
})

export type DayWeather = { forecast?: Forecast | undefined; /** Said once, on the first day it is about. */ typical?: Typical | undefined }

const answers = <T>(results: UseQueryResult<T>[]) => results.map((r) => r.data ?? null)
const sameArea = (a: Coords | null, b: Coords | null) => a?.lat === b?.lat && a?.lng === b?.lng

/** Days that share an area, too far ahead for a forecast. Asked about the middle of their time there. */
function stretches(days: DayArea[], now: string) {
  const found: { first: string; area: Coords; dates: string[] }[] = []
  let previous: DayArea | undefined
  for (const day of days) {
    const isAhead = day.area && !day.hasForecast && day.date >= now
    const open = found.at(-1)
    if (isAhead && day.area) {
      if (open && previous && open.dates.at(-1) === previous.date && sameArea(open.area, day.area)) open.dates.push(day.date)
      else found.push({ first: day.date, area: day.area, dates: [day.date] })
    }
    previous = day
  }
  return found.map((s) => ({ ...s, season: seasonOf(s.dates[Math.floor(s.dates.length / 2)] ?? s.first) }))
}

/** The weather by date. Days without any are left out, and failing to load it never holds up the trip. */
export function useTripWeather(trip: Pick<Trip, 'startDate' | 'endDate' | 'items' | 'bookings'>): Map<string, DayWeather> {
  const { startDate, endDate, items, bookings } = trip
  const now = today()
  const plan = useMemo(() => {
    const days = dayAreas({ startDate, endDate, items, bookings }, now)
    const soon = days.flatMap((d) => (d.hasForecast && d.area ? [{ date: d.date, area: d.area }] : []))
    const areas = soon.map((d) => d.area).filter((a, i, all) => all.findIndex((b) => sameArea(a, b)) === i)
    const later = stretches(days, now)
    const typical = new Map(later.map((s) => [JSON.stringify(typicalQuery(s.area, s.season).queryKey), typicalQuery(s.area, s.season)]))
    return { soon, areas, later, typicalKeys: [...typical.keys()], typicalQueries: [...typical.values()] }
  }, [startDate, endDate, items, bookings, now])
  const forecasts = useQueries({ queries: plan.areas.map(forecastQuery), combine: answers<Forecast[]> })
  const typicals = useQueries({ queries: plan.typicalQueries, combine: answers<Typical | null> })
  return useMemo(() => {
    const byDate = new Map<string, DayWeather>()
    for (const { date, area } of plan.soon) {
      const forecast = forecasts[plan.areas.findIndex((a) => sameArea(a, area))]?.find((f) => f.date === date)
      if (forecast) byDate.set(date, { forecast })
    }
    for (const { first, area, season } of plan.later) {
      const typical = typicals[plan.typicalKeys.indexOf(JSON.stringify(typicalQuery(area, season).queryKey))]
      if (typical) byDate.set(first, { typical })
    }
    return byDate
  }, [plan, forecasts, typicals])
}
