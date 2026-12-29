import type { Conditions } from '../packing/packing'
import type { Forecast, Typical } from '../../services/weather'
import type { DayWeather } from './useTripWeather'

export type SkyKind = 'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'downpour' | 'snow' | 'storm'

const SKY: [codes: number[], text: string, kind: SkyKind][] = [
  [[0], 'Clear sky', 'clear'], [[1], 'Mostly clear', 'clear'], [[2], 'Partly cloudy', 'partly'], [[3], 'Cloudy', 'cloudy'], [[45, 48], 'Fog', 'fog'],
  [[51, 53, 55, 56, 57], 'Drizzle', 'drizzle'], [[61, 66, 80], 'Light rain', 'rain'], [[63, 81], 'Rain', 'rain'], [[65, 67, 82], 'Heavy rain', 'downpour'],
  [[71, 73, 75, 77, 85, 86], 'Snow', 'snow'], [[95, 96, 97, 99], 'Thunderstorm', 'storm'],
]

export function skyOf(code: number): { text: string; kind: SkyKind } | null {
  const sky = SKY.find(([codes]) => codes.includes(code))
  return sky ? { text: sky[1], kind: sky[2] } : null
}

/** Percent, or null when it is too small to mention. */
export const rainChance = ({ rain }: Pick<Forecast, 'rain'>) => (rain !== null && rain >= 10 ? Math.round(rain / 10) * 10 : null)

/** Of ten days, how many have rain. */
export const rainyDays = ({ rain }: Pick<Typical, 'rain'>) => Math.round(rain * 10)

export function rainyDaysText(typical: Pick<Typical, 'rain'>): string {
  const days = rainyDays(typical)
  if (days === 0) return 'hardly any rain'
  return days === 10 ? 'rain almost every day' : `rain on about ${days} ${days === 1 ? 'day' : 'days'} in 10`
}

const degrees = (min: number, max: number) => {
  const [low, high] = [Math.round(min), Math.round(max)]
  return low === high ? `${high}°` : `${low} to ${high}°`
}

export function forecastText(forecast: Forecast): string {
  const chance = rainChance(forecast)
  return [skyOf(forecast.code)?.text, degrees(forecast.min, forecast.max), chance !== null && `${chance}% chance of rain`].filter(Boolean).join(', ')
}

/** What to be ready for over the whole trip, or null while nothing is known. */
export function conditions(days: DayWeather[]): Conditions | null {
  const all = days.flatMap(({ forecast, typical }): Conditions[] => {
    if (forecast) return [{ min: forecast.min, max: forecast.max, rainy: (forecast.rain ?? 0) >= 40 }]
    return typical ? [{ min: typical.min, max: typical.max, rainy: typical.rain >= 0.2 }] : []
  })
  if (all.length === 0) return null
  return { min: Math.min(...all.map((d) => d.min)), max: Math.max(...all.map((d) => d.max)), rainy: all.some((d) => d.rainy) }
}

export const conditionsText = ({ min, max, rainy }: Conditions) => `Expect ${degrees(min, max)}${rainy ? ', with some rain' : ''}.`

/** The same, short enough for one line above a day. */
export function shortText({ forecast, typical }: DayWeather): string | null {
  if (forecast) {
    const chance = rainChance(forecast)
    return [skyOf(forecast.code)?.text, degrees(forecast.min, forecast.max), chance !== null && `${chance}% rain`].filter(Boolean).join(', ')
  }
  return typical ? `Usually ${degrees(typical.min, typical.max)}, ${rainyDaysText(typical).replace('on about ', '')}` : null
}

export const typicalText = (typical: Typical) => `Usually ${degrees(typical.min, typical.max)} at this time of year, ${rainyDaysText(typical)}`
