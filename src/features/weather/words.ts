import type { Conditions } from '../packing/packing'
import type { Forecast, Typical } from '../../services/weather'
import type { DayWeather } from './useTripWeather'

const SKY: [codes: number[], text: string][] = [
  [[0], 'Clear sky'], [[1], 'Mostly clear'], [[2], 'Partly cloudy'], [[3], 'Cloudy'], [[45, 48], 'Fog'],
  [[51, 53, 55, 56, 57], 'Drizzle'], [[61, 66, 80], 'Light rain'], [[63, 81], 'Rain'], [[65, 67, 82], 'Heavy rain'],
  [[71, 73, 75, 77, 85, 86], 'Snow'], [[95, 96, 97, 99], 'Thunderstorm'],
]

const degrees = (min: number, max: number) => {
  const [low, high] = [Math.round(min), Math.round(max)]
  return low === high ? `${high}°` : `${low} to ${high}°`
}

export function forecastText({ code, min, max, rain }: Forecast): string {
  const sky = SKY.find(([codes]) => codes.includes(code))?.[1]
  return [sky, degrees(min, max), rain !== null && rain >= 10 && `${Math.round(rain / 10) * 10}% chance of rain`].filter(Boolean).join(', ')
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

export function typicalText({ min, max, rain }: Typical): string {
  const days = Math.round(rain * 10)
  const wet = days === 0 ? 'hardly any rain' : days === 10 ? 'rain almost every day' : `rain on about ${days} ${days === 1 ? 'day' : 'days'} in 10`
  return `Usually ${degrees(min, max)} at this time of year, ${wet}`
}
