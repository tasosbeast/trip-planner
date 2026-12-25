import { addDays } from '../lib/dates'
import type { Coords } from '../lib/types'
import { politeQueue } from './queue'

/** What a day will be like. */
export type Forecast = { date: string; code: number; min: number; max: number; /** Percent, where known. */ rain: number | null }
/** What days around a time of year have been like: averages, and the share of days with rain. */
export type Typical = { min: number; max: number; rain: number }

export const FORECAST_DAYS = 16
const YEARS = 5
const DAYS_AROUND = 7
/** Less than this over a day is hardly noticed. */
const RAINY_MM = 1

const ask = politeQueue(150, 'The weather service')

async function load(url: string, query: Record<string, string | number>, signal: AbortSignal): Promise<Record<string, unknown[]>> {
  const text = new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]))
  const response = await fetch(`${url}?${text}`, { signal })
  if (!response.ok) throw new Error(`The weather service answered ${response.status}`)
  const { daily } = await response.json() as { daily?: Record<string, unknown> }
  return Object.fromEntries(Object.entries(daily ?? {}).filter((entry): entry is [string, unknown[]] => Array.isArray(entry[1])))
}

const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null)

export function parseForecast(daily: Record<string, unknown[]>): Forecast[] {
  return (daily.time ?? []).flatMap((date, i) => {
    const [code, min, max] = ['weather_code', 'temperature_2m_min', 'temperature_2m_max'].map((key) => number(daily[key]?.[i]))
    if (typeof date !== 'string' || code == null || min == null || max == null) return []
    return [{ date, code, min, max, rain: number(daily.precipitation_probability_max?.[i]) }]
  })
}

export function averageOf(years: Record<string, unknown[]>[]): Typical | null {
  const values = (key: string) => years.flatMap((daily) => (daily[key] ?? []).map(number)).filter((v) => v !== null)
  const [min, max, rain] = [values('temperature_2m_min'), values('temperature_2m_max'), values('precipitation_sum')]
  if (min.length === 0 || max.length === 0 || rain.length === 0) return null
  const mean = (all: number[]) => all.reduce((a, b) => a + b, 0) / all.length
  return { min: mean(min), max: mean(max), rain: rain.filter((mm) => mm >= RAINY_MM).length / rain.length }
}

/** About 10 km apart, so neither the hotel nor the exact stops are sent. Weather hardly differs within that. */
export const area = ({ lat, lng }: Coords): Coords => ({ lat: Number(lat.toFixed(1)), lng: Number(lng.toFixed(1)) })

/** The coming days in an area. */
export const loadForecast = ({ lat, lng }: Coords, signal: AbortSignal) => ask(async (s) => parseForecast(await load('https://api.open-meteo.com/v1/forecast', {
  latitude: lat, longitude: lng, daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max', forecast_days: FORECAST_DAYS, timezone: 'auto',
}, s)), signal)

/** Days of the year in steps of ten, so moving a trip a little asks nothing new. */
export const seasonOf = (date: string) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${date.slice(0, 4)}-01-01T00:00:00Z`)) / 86_400_000 / 10) % 37

/** The two weeks around a time of year, in each of the last years that have them. */
export function pastSpans(season: number, today: string): { from: string; to: string }[] {
  const thisYear = Number(today.slice(0, 4))
  return Array.from({ length: YEARS + 2 }, (_, i) => {
    const middle = addDays(`${thisYear - i}-01-01`, season * 10)
    return { from: addDays(middle, -DAYS_AROUND), to: addDays(middle, DAYS_AROUND) }
  })
    // The newest records arrive some days late.
    .filter(({ to }) => to < addDays(today, -7))
    .slice(0, YEARS)
}

export async function loadTypical({ lat, lng }: Coords, season: number, today: string, signal: AbortSignal): Promise<Typical | null> {
  return averageOf(await Promise.all(pastSpans(season, today).map(({ from, to }) => ask((s) => load('https://archive-api.open-meteo.com/v1/archive', {
    latitude: lat, longitude: lng, start_date: from, end_date: to, daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum', timezone: 'auto',
  }, s), signal))))
}
