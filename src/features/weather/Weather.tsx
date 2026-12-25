import type { DayWeather } from './useTripWeather'
import { forecastText, typicalText } from './words'

export function WeatherLine({ weather }: { weather: DayWeather | undefined }) {
  const text = weather?.forecast ? forecastText(weather.forecast) : weather?.typical && typicalText(weather.typical)
  return text ? <p className="day-weather">{text}</p> : null
}

/** Asked for by the licence of the data. */
export function WeatherCredit() {
  return <p className="weather-credit">Weather from <a href="https://open-meteo.com/en/licence" target="_blank" rel="noreferrer">Open-Meteo</a>, rounded and averaged</p>
}
