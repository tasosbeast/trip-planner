import { tripDays } from '../../lib/dates'
import { distanceKm } from '../../lib/geo'
import { firstFit, openings } from '../../lib/hours'
import { travelMinutes } from '../../lib/travelTime'
import type { Booking, Coords, PlanItem, SkippedMeal } from '../../lib/types'
import { itemsForDay } from './groupItems'
import { awayTimes, clock, DAY_STARTS, MEALS, visitLength } from './meals'
import { suggestMode, type Arrangement } from './planOps'

export type Pace = 'relaxed' | 'normal' | 'full'
/** When sightseeing ends. Dinner can be later. */
const DAY_ENDS: Record<Pace, number> = { relaxed: clock('17:00'), normal: clock('19:00'), full: clock('22:00') }
const NIGHT = clock('23:30')
const LAST_LUNCH = clock('15:00')
const LAST_DINNER = clock('22:00')
const MEAL_MINUTES = 60
/** A longer leg than this, in minutes, is a journey of its own and not part of a day out. */
const LONGEST_LEG = 150
/** Prefers evenly filled days, but less than it dislikes travel. */
const BALANCE = 0.15
const WAITING = 0.05
/** The price of using one more day, so a long trip gets a few good days out and not one stop on each. */
const NEW_DAY = 30
/** Stands in for the way from or to a place to sleep that is not known, when other nights have one. */
const NO_STAY = 60
/** Minutes per km on top of travel time, whose rounding would otherwise hide a detour. */
const DISTANCE = 1

export type PlanInput = {
  items: PlanItem[]
  bookings: Booking[]
  skippedMeals: SkippedMeal[]
  startDate: string
  endDate: string
  today: string
  pace: Pace
  /** Also move stops that already have a day but no time. */
  rearrange: boolean
}

export type PlannedStop = { id: string; title: string; /** Minutes after midnight, estimated. */ start: number; isNew: boolean }
export type Proposal = {
  days: { dayIndex: number; stops: PlannedStop[]; travel: number; /** Runs past midnight. */ tooFull: boolean }[]
  left: { id: string; title: string; reason: string }[]
  /** Every stop of each day that changes, in its new order. */
  changes: Arrangement[]
}

type Day = {
  index: number
  date: string
  from: number
  to: number
  /** Nothing can happen after this, not even dinner. */
  last: number
  morning: Coords | null
  evening: Coords | null
  opening: number
  lunchSkipped: boolean
  stops: PlanItem[]
  /** Problems the day already had, which must not grow. */
  allowed: Problems
}
type Problems = { late: number; over: number; clashes: number }
type Run = Problems & { cost: number; travel: number; starts: number[] }

const legMinutes = (from: Coords, to: Coords) => {
  const km = distanceKm(from, to)
  return travelMinutes(km, km <= 1.5 ? 'walk' : km <= 25 ? 'bus' : 'car')
}

/** Walks through a day in order and adds up travel, waiting and anything that does not work. */
function run(day: Day, stops: PlanItem[], movable: Set<string>): Run {
  const result: Run = { late: 0, over: 0, clashes: 0, cost: 0, travel: 0, starts: [] }
  const isLunch = (time: string) => clock(time) >= MEALS.lunch.from && clock(time) <= MEALS.lunch.to
  const isDinner = (time: string) => clock(time) >= MEALS.dinner.from && clock(time) <= MEALS.dinner.to
  const food = stops.filter((s) => s.type === 'food')
  let lunchTaken = food.some((s) => s.time && isLunch(s.time))
  let dinnerTaken = food.some((s) => s.time && isDinner(s.time))
  let lunchGap = !day.lunchSkipped && !lunchTaken && !food.some((s) => !s.time)
  let free = day.from
  let here = day.morning
  let waiting = 0
  let busy = 0
  let km = 0

  for (const stop of stops) {
    const travel = here && stop.coords ? legMinutes(here, stop.coords) : 0
    if (travel > LONGEST_LEG && movable.has(stop.id)) result.clashes++
    const arrive = free + travel
    const visit = visitLength(stop)
    const open = movable.has(stop.id) ? openings(stop.hours, day.date) : null
    /** Waits for the doors to open. Being shut out counts as something that does not work. */
    const whenOpen = (from: number) => {
      const at = open ? firstFit(open, from, visit) : from
      if (at === null) result.clashes++
      return at ?? from
    }
    let start = arrive
    if (stop.time) {
      result.late += Math.max(0, arrive - clock(stop.time))
      start = Math.max(arrive, clock(stop.time))
    } else if (stop.type === 'food') {
      if (!lunchTaken && arrive <= LAST_LUNCH) {
        start = Math.max(arrive, MEALS.lunch.from)
        lunchTaken = true
      } else if (!dinnerTaken && arrive <= LAST_DINNER) {
        start = Math.max(arrive, MEALS.dinner.from)
        dinnerTaken = true
      } else result.clashes++
      start = whenOpen(start)
      result.over += Math.max(0, start + visit - day.last)
    } else {
      if (lunchGap && arrive + visit > LAST_LUNCH - MEAL_MINUTES / 2 && arrive >= MEALS.lunch.from) {
        if (arrive < MEALS.lunch.to) start = arrive + MEAL_MINUTES
        lunchGap = false
      }
      start = whenOpen(start)
      result.over += Math.max(0, start + visit - day.to)
    }
    result.starts.push(stop.time ? clock(stop.time) : start)
    result.travel += travel
    waiting += start - arrive
    busy += travel + visit
    km += here && stop.coords ? distanceKm(here, stop.coords) : 0
    free = start + visit
    here = stop.coords ?? here
  }
  const home = here && day.evening && stops.length > 0 ? legMinutes(here, day.evening) : 0
  if (here && day.evening && stops.length > 0) km += distanceKm(here, day.evening)
  result.cost = (stops.length > 0 ? day.opening : 0) + result.travel + home + km * DISTANCE + waiting * WAITING + (BALANCE * busy ** 2) / Math.max(60, day.to - day.from)
  return result
}

/** The longest stretch of the day you are free at the destination. */
function freeTime(date: string, { startDate, endDate, bookings, pace }: PlanInput): Pick<Day, 'from' | 'to' | 'last'> {
  const away = awayTimes({ date, tripStart: startDate, tripEnd: endDate, bookings }, (kind) => (kind === 'flight' ? [150, 60] : [40, 20]))
  let stretches: [number, number][] = [[DAY_STARTS, NIGHT]]
  for (const [from, to] of away) {
    stretches = stretches.flatMap(([a, b]): [number, number][] => [[a, Math.min(b, from)], [Math.max(a, to), b]]).filter(([a, b]) => b > a)
  }
  const [from, last] = stretches.toSorted((a, b) => b[1] - b[0] - (a[1] - a[0]))[0] ?? [DAY_STARTS, DAY_STARTS]
  return { from, last, to: Math.min(last, DAY_ENDS[pace]) }
}

/**
 * Spreads places over the days of a trip: close ones together, in an order that avoids doubling back,
 * within the time there is. The same input always gives the same plan.
 */
export function planDays(input: PlanInput): Proposal {
  const { items, bookings, skippedMeals, startDate, endDate, today, rearrange } = input
  const canMove = (item: PlanItem) => item.coords !== null && !item.time && item.type !== 'stay'
  const ideas = itemsForDay(items, null)
  const left: Proposal['left'] = []
  const pool: PlanItem[] = []
  for (const idea of ideas) {
    const reason = idea.type === 'stay' ? 'A place to sleep. Use “Add a stay” for it.' : !idea.coords ? 'No location yet, so there is no telling what it is close to.' : null
    if (reason) left.push({ id: idea.id, title: idea.title, reason })
    else pool.push(idea)
  }

  const dates = tripDays(startDate, endDate)
  const hasStays = bookings.some((b) => b.kind === 'stay' && b.coords)
  const days = dates.flatMap((date, index): Day[] => {
    // Days gone by are skipped during a trip. A trip that is over can still be sorted out.
    if (date < today && today <= endDate) return []
    const stay = (sleeps: (b: Booking) => boolean) => bookings.find((b) => b.kind === 'stay' && b.coords && sleeps(b))?.coords ?? null
    const morning = stay((b) => b.startDate < date && b.endDate >= date)
    const evening = stay((b) => b.startDate <= date && b.endDate > date)
    return [{
      index, date, ...freeTime(date, input), morning, evening,
      opening: NEW_DAY + (hasStays ? (morning ? 0 : NO_STAY) + (evening ? 0 : NO_STAY) : 0),
      lunchSkipped: skippedMeals.some((m) => m.dayIndex === index && m.meal === 'lunch'),
      stops: itemsForDay(items, index),
      allowed: { late: 0, over: 0, clashes: 0 },
    }]
  })
  const original = new Map(days.map((d) => [d.index, d.stops]))
  if (rearrange) {
    for (const day of days) {
      pool.push(...day.stops.filter(canMove))
      day.stops = day.stops.filter((s) => !canMove(s))
    }
  }
  const movable = new Set(pool.map((i) => i.id))
  for (const day of days) {
    // An early start you chose yourself brings the whole day forward.
    const early = day.stops.find((s) => s.time)
    if (early?.time && day.from === DAY_STARTS && clock(early.time) < DAY_STARTS) {
      day.from = clock(early.time) - (day.morning && early.coords ? legMinutes(day.morning, early.coords) : 0)
    }
  }
  for (const day of days) day.allowed = run(day, day.stops, movable)

  const works = (r: Run, { allowed }: Day) => r.late <= allowed.late && r.over <= allowed.over && r.clashes <= allowed.clashes
  const costOf = (day: Day) => run(day, day.stops, movable).cost
  type Spot = { day: Day; at: number; added: number }
  /** The cheapest place for a stop in one day, if it fits at all. */
  function bestIn(day: Day, item: PlanItem): Spot | null {
    // A day that is already too full gets nothing more.
    if (day.to <= day.from || day.allowed.over > 0) return null
    const before = costOf(day)
    let best: Spot | null = null
    for (let at = 0; at <= day.stops.length; at++) {
      const r = run(day, day.stops.toSpliced(at, 0, item), movable)
      if (works(r, day) && (!best || r.cost - before < best.added)) best = { day, at, added: r.cost - before }
    }
    return best
  }

  /** Places what fits, starting with the stops that would suffer most from waiting their turn. */
  function placeAll(waiting: PlanItem[]): PlanItem[] {
    const options = new Map(waiting.map((item) => [item.id, new Map(days.map((d) => [d.index, bestIn(d, item)]))]))
    let rest = waiting
    for (;;) {
      let choice: { item: PlanItem; spot: Spot; regret: number } | null = null
      for (const item of rest) {
        const spots = [...(options.get(item.id)?.values() ?? [])].filter((s) => s !== null).sort((a, b) => a.added - b.added)
        const [first, second] = spots
        if (!first) continue
        const regret = second ? second.added - first.added : 1000
        if (!choice || regret > choice.regret) choice = { item, spot: first, regret }
      }
      if (!choice) return rest
      const { item, spot } = choice
      spot.day.stops = spot.day.stops.toSpliced(spot.at, 0, item)
      rest = rest.filter((i) => i !== item)
      for (const other of rest) options.get(other.id)?.set(spot.day.index, bestIn(spot.day, other))
    }
  }

  /** Moves and swaps single stops for as long as that makes the plan better. */
  function improve() {
    for (let pass = 0; pass < 12; pass++) {
      let better = false
      for (const item of pool) {
        const from = days.find((d) => d.stops.includes(item))
        if (!from) continue
        const was = from.stops
        const saved = costOf(from)
        from.stops = was.filter((s) => s !== item)
        const gain = saved - costOf(from)
        const spot = days.flatMap((d) => bestIn(d, item) ?? []).sort((a, b) => a.added - b.added)[0]
        if (spot && spot.added < gain - 0.5 && works(run(from, from.stops, movable), from)) {
          spot.day.stops = spot.day.stops.toSpliced(spot.at, 0, item)
          better = true
        } else from.stops = was
      }
      for (const [i, a] of pool.entries()) {
        for (const b of pool.slice(i + 1)) {
          const [dayA, dayB] = [days.find((d) => d.stops.includes(a)), days.find((d) => d.stops.includes(b))]
          if (!dayA || !dayB || dayA === dayB) continue
          const [nextA, nextB] = [dayA.stops.with(dayA.stops.indexOf(a), b), dayB.stops.with(dayB.stops.indexOf(b), a)]
          const [runA, runB] = [run(dayA, nextA, movable), run(dayB, nextB, movable)]
          if (runA.cost + runB.cost < costOf(dayA) + costOf(dayB) - 0.5 && works(runA, dayA) && works(runB, dayB)) {
            dayA.stops = nextA
            dayB.stops = nextB
            better = true
          }
        }
      }
      // Turning a stretch around undoes a loop that moving one stop at a time cannot.
      for (const day of days) {
        for (let from = 0; from < day.stops.length - 1; from++) {
          for (let to = from + 2; to <= day.stops.length; to++) {
            const stretch = day.stops.slice(from, to)
            if (!stretch.every((s) => movable.has(s.id))) break
            const next = day.stops.toSpliced(from, stretch.length, ...stretch.toReversed())
            const turned = run(day, next, movable)
            if (turned.cost < costOf(day) - 0.5 && works(turned, day)) {
              day.stops = next
              better = true
            }
          }
        }
      }
      if (!better) return
    }
  }

  let rest = placeAll(pool)
  improve()
  if (rest.length > 0) rest = placeAll(rest)

  for (const item of rest) {
    const home = days.find((d) => d.index === item.dayIndex)
    if (home) {
      // It had a day already, so it stays there even when the day is too full.
      home.stops = [...home.stops, item]
      continue
    }
    const reason = !days.some((d) => d.to > d.from)
      ? 'There is no free day left in this trip.'
      : days.every((d) => openings(item.hours, d.date)?.length === 0)
        ? 'It is closed on every day you could go.'
        : item.type === 'food'
        ? 'No free lunch or dinner fits it.'
        : 'It does not fit in the time left. Try a fuller pace or a shorter visit.'
    left.push({ id: item.id, title: item.title, reason })
  }

  const changed = days.filter((d) => {
    const was = original.get(d.index) ?? []
    return was.length !== d.stops.length || was.some((s, i) => s !== d.stops[i])
  })
  return {
    days: days.filter((d) => d.stops.length > 0).map((d) => {
      const { starts, travel } = run(d, d.stops, movable)
      return { dayIndex: d.index, travel, tooFull: Math.max(...starts) >= clock('24:00'), stops: d.stops.map((s, i) => ({ id: s.id, title: s.title, start: starts[i] ?? 0, isNew: s.dayIndex !== d.index })) }
    }),
    left,
    changes: changed.flatMap((d) => d.stops.map((stop, position) => ({
      id: stop.id, dayIndex: d.index, position, travelMode: modeInto(stop, before(d.stops, stop), before(original.get(d.index) ?? [], stop)),
    }))),
  }
}

/** The located stop you come from. */
const before = (stops: PlanItem[], stop: PlanItem) => stops.slice(0, Math.max(0, stops.indexOf(stop))).findLast((s) => s.coords) ?? null

/** A chosen transport is kept while the leg is the same, and replaced when it no longer makes sense. */
function modeInto(stop: PlanItem, from: PlanItem | null, was: PlanItem | null) {
  if (from === was && stop.travelMode) return stop.travelMode
  return suggestMode(from?.coords ?? null, stop.coords) ?? (stop.travelMode === 'walk' ? null : stop.travelMode)
}
