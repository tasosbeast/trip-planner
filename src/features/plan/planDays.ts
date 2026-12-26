import { tripDays } from '../../lib/dates'
import { distanceKm } from '../../lib/geo'
import { firstFit, openings } from '../../lib/hours'
import { travelMinutes } from '../../lib/travelTime'
import type { Booking, Coords, PlanItem, SkippedMeal } from '../../lib/types'
import { orderDays } from './dayOrder'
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
/** The same for the way from or back to where you sleep, and for all the travel of a day out. */
const LONGEST_FROM_STAY = 180
const LONGEST_DAY_OUT = 360
/** Far stops share a day only up to this much travel. */
const LONGEST_FAR_DAY = 540
/** Moving to a stay further away than this, in minutes, is probably a flight. */
const LONGEST_MOVE = 300
/** After sightseeing ends, how long until you should be back. */
const BACK_BY = 120
/** Prefers evenly filled days, but less than it dislikes travel. */
const BALANCE = 0.15
const WAITING = 0.05
/** The price of using one more day, so a long trip gets a few good days out and not one stop on each. */
const NEW_DAY = 30
/** Stands in for the way from or to a place to sleep that is not known, when other nights have one. */
const NO_STAY = 60
/** Minutes per km on top of travel time, whose rounding would otherwise hide a detour. */
const DISTANCE = 1
/** More than any gain, so an order of days that does not work never wins. */
const BROKEN = 1e6
/** How many empty days, besides those in use, a day out may move to. */
const SPARE_DAYS = 14
/** A day that starts further than this from where the last one ended, in km, says so. */
const FAR = 50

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

export type PlannedStop = { id: string; title: string; /** Minutes after midnight, estimated. */ start: number; isNew: boolean; /** The one before it that is not over by its set time. */ overlaps: string | null }
export type Proposal = {
  days: {
    dayIndex: number
    stops: PlannedStop[]
    travel: number
    /** Runs past midnight. */
    tooFull: boolean
    /** Km from where the day before ended, when that is a journey of its own. */
    farFromLast: number | null
    /** Too far from where you sleep for a normal day out. */
    farFromStay: boolean
    /** Km from the last stop to a new stay, when that is a journey of its own. */
    toNextStay: number | null
  }[]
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
  /** Where a ticket brings you before the stops of this day, and where one leaves from after them. */
  tickets: { before: Ticket[]; after: Ticket[] }
  opening: number
  lunchSkipped: boolean
  stops: PlanItem[]
  /** Holds a stop that is too far from every stay, for want of a better day. */
  isFar: boolean
  /** Problems the day already had, which must not grow. */
  allowed: Problems
}
type Ticket = { from: Coords | null; to: Coords | null }
type Problems = { late: number; over: number; clashes: number }
type Run = Problems & { cost: number; travel: number; starts: number[] }

const legMinutes = (from: Coords, to: Coords) => {
  const km = distanceKm(from, to)
  return travelMinutes(km, km <= 1.5 ? 'walk' : km <= 25 ? 'bus' : 'car')
}

const legCost = (from: Coords, to: Coords) => legMinutes(from, to) + distanceKm(from, to) * DISTANCE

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
  /** The way to a new stay is travelled anyway, so it does not count as a detour. */
  const move = day.morning && day.evening && day.morning !== day.evening ? legMinutes(day.morning, day.evening) : 0
  const reach = Math.max(LONGEST_FROM_STAY, move)
  /** A far stop with the day to itself takes the time it takes. */
  const isAlone = day.isFar && stops.length === 1

  for (const stop of stops) {
    const travel = here && stop.coords ? legMinutes(here, stop.coords) : 0
    const isFromStay = here !== null && here === day.morning
    if (!(isFromStay && day.isFar) && travel > (isFromStay ? reach : LONGEST_LEG) && movable.has(stop.id)) result.clashes++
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
      result.over += Math.max(0, start + visit - (isAlone ? day.last : day.to))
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
  if (!isAlone) {
    if (home > reach && !day.isFar) result.clashes++
    if ((day.morning || day.evening) && result.travel + home - move > (day.isFar ? LONGEST_FAR_DAY : LONGEST_DAY_OUT)) result.clashes++
    const last = stops.at(-1)
    if (last && last.type !== 'food' && !last.time && movable.has(last.id)) {
      result.over += Math.max(0, free + Math.min(home, LONGEST_MOVE) - Math.max(day.to, Math.min(day.last, day.to + BACK_BY)))
    }
  }
  if (here && day.evening && stops.length > 0) km += distanceKm(here, day.evening)
  result.cost = (stops.length > 0 ? day.opening : 0) + result.travel + home + km * DISTANCE + waiting * WAITING + (BALANCE * busy ** 2) / Math.max(60, day.to - day.from)
  return result
}

/** Of the stops before a set time, one that is still going on then. Estimates are shown to five minutes. */
function stillGoing(stops: PlanItem[], starts: number[], index: number): string | null {
  const [stop, start = 0] = [stops[index], starts[index]]
  if (!stop?.time) return null
  return stops.slice(0, index).findLast((s, i) => starts[i]! < start + visitLength(stop) && starts[i]! + visitLength(s) >= start + 5)?.title ?? null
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

/** The journeys of one day, before or after its stops. Rental cars go where you go, so they say nothing. */
function ticketsOn(date: string, freeFrom: number, bookings: Booking[]): Day['tickets'] {
  const tickets: Day['tickets'] = { before: [], after: [] }
  const time = (b: Booking) => (b.startDate === date ? b.startTime : b.endTime) ?? ''
  const today = bookings.filter((b) => b.kind !== 'stay' && b.kind !== 'car' && (b.startDate === date || b.endDate === date))
  for (const b of today.toSorted((x, y) => time(x).localeCompare(time(y)))) {
    const lands = b.endDate === date
    const from = b.startDate === date ? b.fromCoords : null
    const isBefore = lands && (!b.endTime || clock(b.endTime) <= freeFrom)
    tickets[isBefore ? 'before' : 'after'].push({ from, to: lands ? b.toCoords : null })
  }
  return tickets
}

/** Follows the trip from day to day, and gives each day the place it starts from when no hotel says so. */
function follow(days: Day[], stopsOf: (day: Day) => PlanItem[], start: Coords | null, onLeg: (from: Coords, to: Coords, day: Day, isFirstStop: boolean) => void) {
  let here = start
  const go = (to: Coords | null, day: Day, isFirstStop = false) => {
    if (here && to) onLeg(here, to, day, isFirstStop)
    here = to ?? here
  }
  for (const day of days) {
    if (day.morning) here = day.morning
    for (const ticket of day.tickets.before) {
      go(ticket.from, day)
      here = ticket.to ?? here
    }
    const stops = stopsOf(day)
    const first = stops.find((s) => s.coords)?.coords
    // The way from and to a known hotel is already part of the day itself.
    if (first) {
      if (!day.morning || day.tickets.before.length > 0) go(first, day, true)
      here = stops.findLast((s) => s.coords)?.coords ?? here
      if (day.evening && day.tickets.after.length === 0) here = day.evening
    }
    for (const ticket of day.tickets.after) {
      go(ticket.from, day)
      here = ticket.to ?? here
    }
    go(day.evening, day)
  }
}

/**
 * Spreads places over the days of a trip: close ones together, in an order that avoids doubling back,
 * with each day starting near where the last one ended, within the time there is. The same input always gives the same plan.
 */
export function planDays(input: PlanInput): Proposal {
  const { items, bookings, skippedMeals, startDate, endDate, today, rearrange } = input
  const canMove = (item: PlanItem) => item.coords !== null && !item.time && item.type !== 'stay'
  const ideas = itemsForDay(items, null)
  const left: Proposal['left'] = []
  const pool: PlanItem[] = []
  for (const idea of ideas) {
    const reason = idea.type === 'stay' ? 'A place to sleep. Open it and choose the nights.' : !idea.coords ? 'No location yet, so there is no telling what it is close to.' : null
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
    const free = freeTime(date, input)
    return [{
      index, date, ...free, morning, evening, tickets: ticketsOn(date, free.from, bookings),
      opening: NEW_DAY + (hasStays ? (morning ? 0 : NO_STAY) + (evening ? 0 : NO_STAY) : 0),
      lunchSkipped: skippedMeals.some((m) => m.dayIndex === index && m.meal === 'lunch'),
      stops: itemsForDay(items, index),
      isFar: false,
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

  /** Where you are when the days to plan begin, during a trip. */
  const start = items
    .filter((i) => i.coords && i.dayIndex !== null && i.dayIndex < (days[0]?.index ?? 0))
    .sort((a, b) => a.dayIndex! - b.dayIndex! || a.position - b.position).at(-1)?.coords ?? null

  /** Swaps the contents of whole days, so the trip is one route and not a jump back and forth. */
  function connect() {
    const isUsed = (day: Day) => day.stops.some((s) => movable.has(s.id))
    // Without anything tied to a date, one empty day is as good as another.
    const isTied = days.some((d) => d.morning || d.evening || d.tickets.before.length + d.tickets.after.length > 0 || d.stops.some((s) => !movable.has(s.id)))
    const spare = new Set(days.filter((d) => isTied && !isUsed(d) && d.to > d.from && d.allowed.over === 0).slice(0, SPARE_DAYS))
    const slots = days.filter((d) => isUsed(d) || spare.has(d))
    const matters = days.filter((d) => slots.includes(d) || d.stops.length > 0 || d.morning || d.evening || d.tickets.before.length + d.tickets.after.length > 0)
    const slotOf = new Map(slots.map((d, i) => [d, i]))
    const fixed = slots.map((d) => d.stops.filter((s) => !movable.has(s.id)))
    const first = slots.map((d) => d.stops.filter((s) => movable.has(s.id)))

    type Filled = { stops: PlanItem[]; cost: number }
    const known = slots.map((day, i) => new Map<PlanItem[], Filled>([[first[i]!, { stops: day.stops, cost: costOf(day) }]]))
    /** The best way to fit a day out into a day, around what is fixed there. */
    function fill(slot: number, block: PlanItem[]): Filled {
      const before = known[slot]!.get(block)
      if (before) return before
      const [day, stay] = [slots[slot]!, fixed[slot]!]
      let best: Filled = { stops: stay, cost: Infinity }
      for (let at = 0; at <= (block.length ? stay.length : 0); at++) {
        const stops = stay.toSpliced(at, 0, ...block)
        const r = run(day, stops, movable)
        const fits = works(r, day) && (block.length === 0 || (day.to > day.from && day.allowed.over === 0))
        const cost = r.cost + (fits ? 0 : BROKEN)
        if (cost < best.cost) best = { stops, cost }
      }
      known[slot]!.set(block, best)
      return best
    }
    const turned = new Map<PlanItem[], PlanItem[]>()
    const turn = (block: PlanItem[]) => {
      if (block.length < 2) return block
      const back = turned.get(block) ?? block.toReversed()
      turned.set(block, back).set(back, block)
      return back
    }

    // The same few legs are asked for many thousands of times.
    const legs = new Map<Coords, Map<Coords, number>>()
    const leg = (from: Coords, to: Coords) => {
      const row = legs.get(from) ?? new Map<Coords, number>()
      const cost = row.get(to) ?? legCost(from, to)
      legs.set(from, row.set(to, cost))
      return cost
    }

    const order = orderDays({
      first, turn,
      isEmpty: (block) => block.length === 0,
      gap: (a, b) => leg(a.at(-1)!.coords!, b[0]!.coords!),
      cost: (blocks) => {
        let total = 0
        blocks.forEach((block, i) => { total += fill(i, block).cost })
        const stopsOf = (day: Day) => {
          const slot = slotOf.get(day)
          return slot === undefined ? day.stops : fill(slot, blocks[slot]!).stops
        }
        follow(matters, stopsOf, start, (from, to) => { total += leg(from, to) })
        return total
      },
    })
    const next = order.map((block, i) => fill(i, block).stops)
    slots.forEach((day, i) => { day.stops = next[i]! })
  }

  /** The least bad day for a stop that no stay is close to. */
  function bestFar(item: PlanItem): Spot | null {
    let best: Spot | null = null
    for (const day of days) {
      const was = day.isFar
      day.isFar = true
      const spot = bestIn(day, item)
      day.isFar = was
      if (spot && (!best || spot.added < best.added)) best = spot
    }
    return best
  }
  function placeFar(item: PlanItem, { day, at }: Spot) {
    day.isFar = true
    day.stops = day.stops.toSpliced(at, 0, item)
  }

  // Stops far from every stay suit few days, so those that must have a day choose first.
  const farOff = pool.filter((item) => days.every((d) => !bestIn(d, item)))
  const placed = new Set<PlanItem>()
  for (const item of farOff) {
    const spot = item.dayIndex === null ? null : bestFar(item)
    if (!spot) continue
    placeFar(item, spot)
    placed.add(item)
  }
  let rest = placeAll(pool.filter((i) => !placed.has(i)))
  improve()
  if (rest.length > 0) rest = placeAll(rest)
  connect()

  for (const item of rest) {
    const far = bestFar(item)
    if (far && item.dayIndex !== null) {
      placeFar(item, far)
      continue
    }
    const home = days.find((d) => d.index === item.dayIndex)
    if (home) {
      // It had a day already, so it stays there even when the day is too full.
      home.stops = [...home.stops, item]
      continue
    }
    const reason = far
      ? 'Too far from where you sleep for a day out. Add a stay closer to it.'
      : !days.some((d) => d.to > d.from)
      ? 'There is no free day left in this trip.'
      : days.every((d) => openings(item.hours, d.date)?.length === 0)
        ? 'It is closed on every day you could go.'
        : item.type === 'food'
        ? 'No free lunch or dinner fits it.'
        : 'It does not fit in the time left. Try a fuller pace or a shorter visit.'
    left.push({ id: item.id, title: item.title, reason })
  }

  // The first far stops may have taken the days that suit the later ones better.
  if (days.some((d) => d.isFar)) improve()

  const far = new Map<number, number>()
  follow(days, (d) => d.stops, start, (from, to, day, isFirstStop) => {
    const km = distanceKm(from, to)
    if (isFirstStop && km >= FAR) far.set(day.index, km)
  })
  const changed = days.filter((d) => {
    const was = original.get(d.index) ?? []
    return was.length !== d.stops.length || was.some((s, i) => s !== d.stops[i])
  })
  return {
    days: days.filter((d) => d.stops.length > 0).map((d) => {
      const { starts, travel } = run(d, d.stops, movable)
      const end = d.tickets.after.length === 0 ? d.stops.findLast((s) => s.coords)?.coords : null
      const back = end && d.evening ? distanceKm(end, d.evening) : 0
      const isMoving = d.morning !== d.evening && back >= FAR
      return { dayIndex: d.index, travel: travel + (end && d.evening && !isMoving ? legMinutes(end, d.evening) : 0), farFromStay: d.isFar && !works(run({ ...d, isFar: false }, d.stops, movable), d), toNextStay: isMoving ? back : null, farFromLast: far.get(d.index) ?? null, tooFull: Math.max(...starts) >= clock('24:00'), stops: d.stops.map((s, i) => ({ id: s.id, title: s.title, start: starts[i] ?? 0, isNew: s.dayIndex !== d.index, overlaps: stillGoing(d.stops, starts, i) })) }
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
