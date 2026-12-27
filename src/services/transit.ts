import { addDays } from '../lib/dates'
import { distanceKm } from '../lib/geo'
import type { Coords, TravelMode } from '../lib/types'
import { politeQueue } from './queue'
import type { Route } from './routes'

export type TransitMode = Extract<TravelMode, 'metro' | 'tram' | 'bus' | 'train' | 'ferry'>
/** A stop on the way of a ride. */
export type Call = { name: string; coords: Coords; /** Minutes after you get on, by the timetable. */ minute: number }
export type RidePart = {
  mode: TransitMode | 'walk'
  /** What is written on the front, like 728 or M3. */
  name: string | null
  from: string
  to: string
  minutes: number
  /** Stops until you get off, that one included. */
  stops: number
  line: [number, number][]
  /** From where you get on to where you get off. Empty when not all are known, and missing on ways kept from before. */
  calls?: Call[]
  /** What is written on the front as where it goes. */
  towards?: string | null
  /** When it leaves, for a journey looked up for right now. */
  leaves?: string | null
  /** The time comes from the vehicle itself, and not only from the timetable. */
  isLive?: boolean
}
export type Journey = Route & { parts: RidePart[] }

const SERVICE = 'https://api.transitous.org/api/v5/plan'
/** Kinds of the service that count as each of ours. Some cities call their metro a suburban train. */
const KINDS: Record<TransitMode, string[]> = {
  metro: ['SUBWAY', 'SUBURBAN'],
  tram: ['TRAM', 'CABLE_CAR', 'FUNICULAR', 'AERIAL_LIFT'],
  bus: ['BUS', 'COACH'],
  train: ['REGIONAL_RAIL', 'SUBURBAN', 'REGIONAL_FAST_RAIL', 'LONG_DISTANCE', 'HIGHSPEED_RAIL', 'NIGHT_RAIL'],
  ferry: ['FERRY'],
}
/** Beyond this it is a journey to look up and book, not a way around town. */
const FARTHEST_KM = 150
/** To the first stop, and from the last. A palace on a hill can be far from any. */
const FARTHEST_WALK_S = '1800'
const isTransit = (mode: TravelMode): mode is TransitMode => mode in KINDS

export const transitFor = (mode: TravelMode | null, from: Coords, to: Coords): TransitMode | null =>
  mode && isTransit(mode) && distanceKm(from, to) <= FARTHEST_KM ? mode : null

/** Unpacks the usual compressed line, with latitude first. */
export function decodeLine(points: string, precision: number): [number, number][] {
  const line: [number, number][] = []
  const scale = 10 ** precision
  let at = 0
  let [lat, lng] = [0, 0]
  const next = () => {
    let [value, factor] = [0, 1]
    let chunk: number
    do {
      chunk = points.charCodeAt(at++) - 63
      // Multiplied, since shifting would overflow at this precision.
      value += (chunk & 31) * factor
      factor *= 32
    } while (chunk >= 32)
    return value % 2 === 1 ? -(value + 1) / 2 : value / 2
  }
  while (at < points.length) {
    lat += next()
    lng += next()
    line.push([lng / scale, lat / scale])
  }
  return line
}

type RawStop = { name?: string; lat?: number; lon?: number; arrival?: string; departure?: string }
type RawLeg = {
  mode?: string
  duration?: number
  routeShortName?: string
  displayName?: string
  from?: RawStop
  to?: RawStop
  intermediateStops?: RawStop[]
  headsign?: string
  startTime?: string
  realTime?: boolean
  cancelled?: boolean
  legGeometry?: { points?: string; precision?: number }
}
type Raw = { itineraries?: { duration?: number; endTime?: string; legs?: RawLeg[] }[] } | null

/** Bilingual names come as "สยาม;Siam". The last one is for visitors. */
const stopName = (name: string | undefined) => name?.split(';').at(-1)?.trim() ?? ''

function callsOf({ from, to, intermediateStops = [] }: RawLeg): Call[] {
  const start = Date.parse(from?.departure ?? '')
  const calls = [from, ...intermediateStops, to].flatMap((stop, i): Call[] => {
    const name = stopName(stop?.name)
    const minute = i === 0 ? 0 : (Date.parse(stop?.arrival ?? stop?.departure ?? '') - start) / 60_000
    return stop && name && typeof stop.lat === 'number' && typeof stop.lon === 'number' && Number.isFinite(minute)
      ? [{ name, coords: { lat: stop.lat, lng: stop.lon }, minute: Math.max(0, minute) }]
      : []
  })
  // With one missing, counting them would be wrong.
  return calls.length === intermediateStops.length + 2 ? calls : []
}

type Option = Journey & { /** As the service names them, for each part. */ kinds: string[]; /** When you get there, in milliseconds. */ ends: number }

export function parseJourneys(json: unknown): Option[] {
  const { itineraries } = (json as Raw) ?? {}
  if (!Array.isArray(itineraries)) throw new Error('Unexpected journey answer')
  return itineraries.flatMap(({ duration, endTime, legs }): Option[] => {
    if (typeof duration !== 'number' || !legs?.length || legs.some((l) => l.cancelled)) return []
    const kinds: string[] = []
    const parts: RidePart[] = []
    for (const leg of legs) {
      const kind = leg.mode ?? ''
      const mode = kind === 'WALK' ? 'walk' : (Object.keys(KINDS) as TransitMode[]).find((m) => KINDS[m][0] === kind) ?? (Object.keys(KINDS) as TransitMode[]).toReversed().find((m) => KINDS[m].includes(kind))
      // Something you cannot choose here, such as a flight or an on-demand taxi.
      if (!mode) return []
      const line = decodeLine(leg.legGeometry?.points ?? '', leg.legGeometry?.precision ?? 6)
      kinds.push(kind)
      parts.push({
        mode, line,
        name: mode === 'walk' ? null : (leg.routeShortName || leg.displayName || null),
        from: stopName(leg.from?.name), to: stopName(leg.to?.name),
        minutes: Math.max(1, Math.round((leg.duration ?? 0) / 60)),
        stops: mode === 'walk' ? 0 : (leg.intermediateStops?.length ?? 0) + 1,
        ...(mode === 'walk' ? {} : { calls: callsOf(leg), towards: stopName(leg.headsign) || null, leaves: leg.startTime ?? null, isLive: !!leg.realTime }),
      })
    }
    if (parts.every((p) => p.mode === 'walk')) return []
    const line = parts.flatMap((p) => p.line)
    const km = line.slice(1).reduce((sum, [lng, lat], i) => sum + distanceKm({ lng: line[i]![0], lat: line[i]![1] }, { lng, lat }), 0)
    return [{ parts, kinds, line, km, minutes: Math.round(duration / 60), ends: Date.parse(endTime ?? '') || 0 }]
  })
}

/** Minutes a change is worth, since each one is another chance to miss something. */
const CHANGE = 6
const rides = (journey: Journey) => journey.parts.filter((p) => p.mode !== 'walk')
const effort = (journey: Journey) => journey.minutes + CHANGE * (rides(journey).length - 1)
/** What you spend the most time on. */
export const mainMode = (journey: Journey) => rides(journey).reduce((a, b) => (b.minutes > a.minutes ? b : a)).mode as TransitMode

/** The easiest journey that is mostly by this kind of transport, or else uses it at all. */
export function bestJourney(options: Option[], mode: TransitMode, cost: (option: Option) => number = effort): Journey | null {
  const longest = (o: Option) => o.kinds[o.parts.indexOf(rides(o).reduce((a, b) => (b.minutes > a.minutes ? b : a)))] ?? ''
  const mostly = options.filter((o) => KINDS[mode].includes(longest(o)))
  const some = mostly.length > 0 ? mostly : options.filter((o) => o.kinds.some((k) => KINDS[mode].includes(k)))
  const best = some.sort((a, b) => cost(a) - cost(b))[0]
  if (!best) return null
  const { kinds, ends, ...journey } = best
  void [kinds, ends]
  return journey
}

export type DayKind = 'weekday' | 'saturday' | 'sunday'
export const dayKind = (date: string): DayKind => (['sunday', 'weekday', 'weekday', 'weekday', 'weekday', 'weekday', 'saturday'] as const)[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? 'weekday'

/** Late morning, about local time. Timetables are only known some days ahead, so a similar day next week stands in. */
export function sampleTime(kind: DayKind, lng: number, today: string): string {
  const quiet = /-(12-2[456]|12-31|01-01)$/
  const days = Array.from({ length: 8 }, (_, i) => addDays(today, i + 1)).filter((d) => dayKind(d) === kind)
  const date = days.find((d) => !quiet.test(d)) ?? days[0] ?? today
  return new Date(Date.parse(`${date}T11:00:00Z`) - Math.round(lng / 15) * 3_600_000).toISOString()
}

const ask = politeQueue(1100, 'The timetable service')
/** Before asking again by hand, since after a failure the service is left alone for a while. */
export const retryTimetables = () => ask.wake()
/** The same answer serves every kind of transport between two places. */
const answers = new Map<string, Promise<Option[]>>()

async function plan(from: Coords, to: Coords, time: string, only: TransitMode | null, signal: AbortSignal, urgent: boolean): Promise<Option[]> {
  const params = new URLSearchParams({
    fromPlace: `${from.lat},${from.lng}`, toPlace: `${to.lat},${to.lng}`, time, numItineraries: '8', detailedTransfers: 'false',
    maxPreTransitTime: FARTHEST_WALK_S, maxPostTransitTime: FARTHEST_WALK_S,
    ...(only && { transitModes: KINDS[only].join(',') }),
  })
  return ask(async (limit) => {
    const response = await fetch(`${SERVICE}?${params.toString()}`, { signal: limit })
    if (!response.ok) throw new Error(`Timetables: ${response.status}`)
    return parseJourneys(await response.json())
  }, signal, urgent)
}

export function fetchJourneys(from: Coords, to: Coords, kind: DayKind, today: string, urgent = false): Promise<Option[]> {
  const time = sampleTime(kind, to.lng, today)
  const key = JSON.stringify([from, to, time])
  const known = answers.get(key)
  if (known) return known
  // Not cancelled with whoever asked first, since others may be waiting for it too.
  const answer = plan(from, to, time, null, new AbortController().signal, urgent)
  answers.set(key, answer)
  answer.catch(() => answers.delete(key))
  return answer
}

/** A typical journey mostly by this kind of transport. null when there is none. */
export async function fetchJourney(mode: TransitMode, from: Coords, to: Coords, kind: DayKind, today: string, signal: AbortSignal, urgent = false): Promise<Journey | null> {
  const found = bestJourney(await fetchJourneys(from, to, kind, today, urgent), mode)
  return found ?? bestJourney(await plan(from, to, sampleTime(kind, to.lng, today), mode, signal, urgent), mode)
}

/** Which one gets you there first, setting off now. Not kept anywhere: it starts where you are. */
export async function fetchJourneyNow(mode: TransitMode, from: Coords, to: Coords, signal: AbortSignal): Promise<Journey | null> {
  const near = ({ lat, lng }: Coords) => ({ lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) })
  const time = new Date().toISOString()
  const soonest = (option: Option) => option.ends / 60_000 + CHANGE * (rides(option).length - 1)
  const look = async (only: TransitMode | null) => bestJourney(await plan(near(from), near(to), time, only, signal, true), mode, soonest)
  return (await look(null)) ?? look(mode)
}
