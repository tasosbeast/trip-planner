import { expect, it } from 'vitest'
import type { Coords, PlanItem } from '../../lib/types'
import { newBooking } from '../bookings/bookingOps'
import { planDays, type PlanInput } from './planDays'
import { arrangeItems, newItem } from './planOps'

const make = (id: string, coords: Coords | null, extra: Partial<PlanItem> = {}): PlanItem => ({ ...newItem({ title: id, type: 'sight', coords }), id, ...extra })
/** Kilometres east and north of the centre of Lisbon. */
const at = (east: number, north = 0): Coords => ({ lat: 38.71 + north / 111, lng: -9.14 + east / 86.6 })
const plan = (items: PlanItem[], extra: Partial<PlanInput> = {}) =>
  planDays({ items, bookings: [], skippedMeals: [], startDate: '2027-05-12', endDate: '2027-05-13', today: '2027-01-01', pace: 'normal', rearrange: false, ...extra })
const layout = (p: ReturnType<typeof plan>) => p.days.map((d) => d.stops.map((s) => s.id).join(' '))

it('puts places that are close together on the same day', () => {
  const p = plan([make('belem1', at(-6)), make('alfama1', at(1)), make('belem2', at(-6.3)), make('alfama2', at(1.2)), make('belem3', at(-6.1, 0.3)), make('alfama3', at(1.4, 0.2))])
  expect(p.left).toEqual([])
  expect(p.days.map((d) => new Set(d.stops.map((s) => s.id.slice(0, 4))).size)).toEqual([1, 1])
})

it('orders a day without doubling back', () => {
  const [day] = layout(plan([make('c', at(2)), make('a', at(0)), make('d', at(3)), make('b', at(1))], { endDate: '2027-05-12' }))
  expect(['a b c d', 'd c b a']).toContain(day)
})

it('starts from the hotel', () => {
  const hotel = { ...newBooking('stay', '2027-05-11', '2027-05-14'), coords: at(4) }
  expect(layout(plan([make('far', at(0)), make('middle', at(2)), make('near', at(3.5))], { endDate: '2027-05-12', bookings: [{ ...hotel, endDate: '2027-05-12' }] }))).toEqual(['near middle far'])
})

it('keeps stops already on a day, their order and their times', () => {
  const fixed = [
    make('museum', at(0), { dayIndex: 0, position: 0, time: '11:00' }), make('tour', at(0.5), { dayIndex: 0, position: 1, time: '15:00' }),
  ]
  const p = plan([...fixed, make('x', at(0.2)), make('y', at(0.3))], { endDate: '2027-05-12' })
  const stops = p.days[0]!.stops
  expect(stops.filter((s) => !s.isNew).map((s) => [s.id, s.start])).toEqual([['museum', 660], ['tour', 900]])
  expect(stops).toHaveLength(4)
})

it('starts early when a stop has an early time', () => {
  const early = make('train', at(0), { dayIndex: 0, position: 0, time: '08:00', visitMinutes: 30 })
  const stops = plan([early, make('x', at(0.2))], { endDate: '2027-05-12' }).days[0]!.stops
  expect(stops.map((s) => s.id)).toEqual(['train', 'x'])
  expect(stops[0]!.start).toBe(480)
  expect(stops[1]!.start).toBeLessThan(540)
})

it('leaves out what does not fit, and says why', () => {
  const p = plan([
    ...Array.from({ length: 12 }, (_, i) => make(`s${i}`, at(i * 0.3))), make('fado', null), make('hostel', at(0), { type: 'stay' }),
  ], { endDate: '2027-05-12' })
  const placed = p.days[0]!.stops
  expect(placed.length).toBeGreaterThanOrEqual(4)
  placed.forEach((s) => expect(s.start + 90).toBeLessThanOrEqual(19 * 60))
  expect(placed.length + p.left.length).toBe(14)
  expect(p.left.find((l) => l.id === 'fado')?.reason).toMatch(/location/)
  expect(p.left.find((l) => l.id === 'hostel')?.reason).toMatch(/Add a stay/)
  expect(p.left.find((l) => l.id.startsWith('s'))?.reason).toMatch(/time left/)
})

it('fits more into a fuller pace and long visits take their time', () => {
  const items = Array.from({ length: 12 }, (_, i) => make(`s${i}`, at(i * 0.3)))
  const count = (extra: Partial<PlanInput>, list = items) => plan(list, { endDate: '2027-05-12', ...extra }).days[0]!.stops.length
  expect(count({ pace: 'full' })).toBeGreaterThan(count({ pace: 'relaxed' }))
  expect(count({}, items.map((i) => ({ ...i, visitMinutes: 240 })))).toBeLessThanOrEqual(2)
})

it('keeps a gap for lunch, and gives food places a mealtime', () => {
  const sights = Array.from({ length: 4 }, (_, i) => make(`s${i}`, at(i * 0.3)))
  const gap = plan(sights, { endDate: '2027-05-12' }).days[0]!.stops
  expect(gap.slice(1).some((s, i) => s.start - gap[i]!.start >= 150)).toBe(true)
  const fed = plan([...sights, make('taverna', at(0.5), { type: 'food' })], { endDate: '2027-05-12' }).days[0]!.stops
  const meal = fed.find((s) => s.id === 'taverna')!.start
  expect((meal >= 720 && meal <= 900) || (meal >= 1140 && meal <= 1320)).toBe(true)
  const many = plan(['a', 'b', 'c'].map((id) => make(id, at(0), { type: 'food' })), { endDate: '2027-05-12' })
  expect(many.days[0]!.stops).toHaveLength(2)
  expect(many.left[0]?.reason).toMatch(/lunch or dinner/)
})

it('uses only the time you are there', () => {
  const flight = (startDate: string, startTime: string, endDate: string, endTime: string) => ({ ...newBooking('flight', startDate, endDate), startDate, startTime, endDate, endTime })
  const items = ['a', 'b', 'c'].map((id, i) => make(id, at(i * 0.2)))
  const days = (bookings: ReturnType<typeof flight>[]) => plan(items, { bookings }).days.map((d) => [d.dayIndex, d.stops[0]?.start])
  expect(days([flight('2027-05-12', '13:00', '2027-05-12', '17:30')]).map(([d]) => d)).toEqual([1])
  // Leaving at night but landing the next day: the first day is spent at home.
  expect(days([flight('2027-05-12', '23:55', '2027-05-13', '09:30')]).map(([d]) => d)).toEqual([1])
  expect(days([flight('2027-05-13', '11:00', '2027-05-13', '15:00')]).map(([d]) => d)).toEqual([0])
})

it('does not plan days that have passed', () => {
  expect(plan([make('a', at(0))], { today: '2027-05-13' }).days.map((d) => d.dayIndex)).toEqual([1])
  // A trip that is over, or was given the wrong year, can still be planned.
  expect(plan([make('a', at(0))], { today: '2028-06-01' }).left).toEqual([])
})

it('makes a few good days out of a long trip, on the days with a hotel close by', () => {
  const hotel = { ...newBooking('stay', '2027-05-12', '2027-05-16'), coords: at(0) }
  const items = Array.from({ length: 8 }, (_, i) => make(`s${i}`, at(1 + i * 0.3)))
  const { days, left } = plan(items, { endDate: '2027-06-02', bookings: [hotel] })
  expect(left).toEqual([])
  expect(days.length).toBeLessThanOrEqual(3)
  expect(Math.min(...days.map((d) => d.stops.length))).toBeGreaterThanOrEqual(2)
  expect(Math.max(...days.map((d) => d.dayIndex))).toBeLessThanOrEqual(4)
})

it('adds nothing to a day that is already too full, and spreads it out when asked', () => {
  const items = [...Array.from({ length: 14 }, (_, i) => make(`s${i}`, at(i * 0.2), { dayIndex: 0, position: i })), make('idea', at(0.1))]
  const kept = plan(items, { endDate: '2027-05-16' })
  expect(kept.days[0]).toMatchObject({ dayIndex: 0, tooFull: true })
  expect(kept.days[0]!.stops).toHaveLength(14)
  expect(plan(items, { endDate: '2027-05-16', rearrange: true }).days.some((d) => d.tooFull)).toBe(false)
})

it('can rearrange stops already on days, without sending any back to Ideas', () => {
  const items = [
    make('belem1', at(-6), { dayIndex: 0, position: 0 }), make('alfama1', at(1), { dayIndex: 0, position: 1 }),
    make('belem2', at(-6.2), { dayIndex: 1, position: 0 }), make('alfama2', at(1.2), { dayIndex: 1, position: 1 }),
    make('booked', at(1.1), { dayIndex: 1, position: 2, time: '18:00' }), make('nowhere', null, { dayIndex: 0, position: 2 }),
  ]
  expect(plan(items).changes).toEqual([])
  const after = arrangeItems(items, plan(items, { rearrange: true }).changes)
  const day = (id: string) => after.find((i) => i.id === id)?.dayIndex
  expect([day('belem1'), day('alfama1')]).toEqual([day('belem2'), day('alfama2')])
  expect([day('booked'), day('nowhere')]).toEqual([1, 0])
  const crowded = Array.from({ length: 15 }, (_, i) => make(`s${i}`, at(i), { dayIndex: 0, position: i }))
  const kept = arrangeItems(crowded, plan(crowded, { rearrange: true, endDate: '2027-05-12' }).changes)
  expect(kept.every((i) => i.dayIndex === 0)).toBe(true)
})

it('sets walking for short legs, and never keeps a walk that became long', () => {
  const items = [make('a', at(0), { dayIndex: 0, position: 0 }), make('b', at(0.5), { dayIndex: 0, position: 1, travelMode: 'tram' }), make('c', at(0.8))]
  const p = plan(items, { endDate: '2027-05-12' })
  const after = arrangeItems(items, p.changes)
  expect(after.find((i) => i.id === 'b')?.travelMode).toBe('tram')
  expect(after.find((i) => i.id === 'c')?.travelMode).toBe('walk')
})

it('loses and repeats nothing on a long trip, and stays quick', () => {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const items = Array.from({ length: 60 }, (_, i) => make(`p${i}`, at(random() * 20 - 10, random() * 14 - 7), { type: i % 6 === 0 ? 'food' : 'sight', visitMinutes: 45 + Math.round(random() * 90) }))
  const started = performance.now()
  const p = plan(items, { endDate: '2027-05-25' })
  expect(performance.now() - started).toBeLessThan(2000)
  const ids = [...p.days.flatMap((d) => d.stops.map((s) => s.id)), ...p.left.map((l) => l.id)]
  expect(ids.toSorted()).toEqual(items.map((i) => i.id).toSorted())
  expect(plan(items, { endDate: '2027-05-25' })).toEqual(p)
})
