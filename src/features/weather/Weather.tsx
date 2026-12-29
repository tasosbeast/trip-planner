import {
  ChevronDown, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudRainWind, CloudSnow, CloudSun, CloudSunRain, Droplet, Sun, Thermometer, ThermometerSun, type LucideIcon,
} from 'lucide-react'
import { useId, useState, type CSSProperties, type ReactNode } from 'react'
import type { Forecast, Typical } from '../../services/weather'
import type { Conditions } from '../packing/packing'
import type { DayWeather } from './useTripWeather'
import { conditionsText, forecastText, rainChance, rainyDays, rainyDaysText, shortText, skyOf, typicalText, type SkyKind } from './words'

type Tone = 'sunny' | 'dull' | 'wet' | 'icy' | 'stormy'
type Look = { Icon: LucideIcon; tone: Tone }

const LOOKS: Record<SkyKind, Look> = {
  clear: { Icon: Sun, tone: 'sunny' }, partly: { Icon: CloudSun, tone: 'sunny' }, cloudy: { Icon: Cloud, tone: 'dull' }, fog: { Icon: CloudFog, tone: 'dull' },
  drizzle: { Icon: CloudDrizzle, tone: 'wet' }, rain: { Icon: CloudRain, tone: 'wet' }, downpour: { Icon: CloudRainWind, tone: 'wet' },
  snow: { Icon: CloudSnow, tone: 'icy' }, storm: { Icon: CloudLightning, tone: 'stormy' },
}

/** Only temperature and rain are known here, so nothing is claimed about the sun. */
function lookOf({ min, max, rainy }: Conditions): Look {
  if (rainy) return max < 2 ? LOOKS.snow : { Icon: CloudSunRain, tone: 'wet' }
  if (max >= 22) return { Icon: ThermometerSun, tone: 'sunny' }
  return { Icon: Thermometer, tone: min < 2 ? 'icy' : 'dull' }
}

/** The same scale everywhere, so days and trips can be compared at a glance. */
const [COLDEST, HOTTEST] = [-10, 40]
const onScale = (degrees: number) => `${Math.min(100, Math.max(0, ((degrees - COLDEST) / (HOTTEST - COLDEST)) * 100))}%`

type CardProps = { look: Look; /** All of it in a sentence, for a screen reader. */ label: string; title: string; min: number; max: number; aside?: ReactNode; className?: string; children?: ReactNode }

function Card({ look: { Icon, tone }, label, title, min, max, aside, className = '', children }: CardProps) {
  return (
    <div className={`weather is-${tone} ${className}`} role="img" aria-label={label}>
      <Icon size={30} strokeWidth={1.6} aria-hidden />
      <div>
        <div className="weather-top"><span>{title}</span>{aside}</div>
        <div className="weather-range">
          <span>{Math.round(min)}°</span>
          <span className="weather-bar" style={{ '--low': onScale(min), '--high': onScale(max) } as CSSProperties} />
          <span>{Math.round(max)}°</span>
        </div>
        {children}
      </div>
    </div>
  )
}

function ForecastCard({ forecast }: { forecast: Forecast }) {
  const sky = skyOf(forecast.code)
  const chance = rainChance(forecast)
  return (
    <Card
      look={LOOKS[sky?.kind ?? 'cloudy']} label={forecastText(forecast)} title={sky?.text ?? 'Forecast'} min={forecast.min} max={forecast.max}
      aside={chance !== null && <span className="weather-chance"><Droplet size={14} fill="currentColor" aria-hidden />{chance}%</span>}
    />
  )
}

function TypicalCard({ typical }: { typical: Typical }) {
  const wet = rainyDays(typical)
  const text = rainyDaysText(typical)
  return (
    <Card look={lookOf({ ...typical, rainy: typical.rain >= 0.2 })} label={typicalText(typical)} title="Usual for this time of year" min={typical.min} max={typical.max}>
      <div className="weather-days">
        <span className="weather-drops">{Array.from({ length: 10 }, (_, i) => <Droplet key={i} className={i < wet ? 'is-lit' : ''} aria-hidden />)}</span>
        {text.charAt(0).toUpperCase() + text.slice(1)}
      </div>
    </Card>
  )
}

export function WeatherCard({ weather }: { weather: DayWeather | undefined }) {
  if (weather?.forecast) return <ForecastCard forecast={weather.forecast} />
  return weather?.typical ? <TypicalCard typical={weather.typical} /> : null
}

/** One quiet line above a day's stops, next to what else is known of the day. It opens the card. */
export function WeatherLine({ weather, children }: { weather: DayWeather | undefined; children?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const card = useId()
  const text = weather && shortText(weather)
  if (!text) return children ? <div className="day-facts">{children}</div> : null
  const { Icon } = weather.forecast ? LOOKS[skyOf(weather.forecast.code)?.kind ?? 'cloudy'] : lookOf({ ...weather.typical!, rainy: weather.typical!.rain >= 0.2 })
  return (
    <>
      <div className="day-facts">
        <button type="button" className="weather-line" aria-expanded={open} aria-controls={open ? card : undefined} onClick={() => setOpen(!open)}>
          <Icon size={18} strokeWidth={1.6} aria-hidden />
          <span>{text}</span>
          <ChevronDown size={14} aria-hidden />
        </button>
        {children}
      </div>
      {open && <div id={card}><WeatherCard weather={weather} /></div>}
    </>
  )
}

/** What to pack for, over the whole trip. */
export function ExpectedWeather({ conditions }: { conditions: Conditions }) {
  return <Card look={lookOf(conditions)} label={conditionsText(conditions)} title={conditions.rainy ? 'Expect some rain' : 'Expect mostly dry days'} min={conditions.min} max={conditions.max} className="is-expected" />
}

/** Asked for by the licence of the data. */
export function WeatherCredit() {
  return <p className="weather-credit">Weather from <a href="https://open-meteo.com/en/licence" target="_blank" rel="noreferrer">Open-Meteo</a>, rounded and averaged</p>
}
