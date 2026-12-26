import { expect, it } from 'vitest'
import { calendarDays } from '../calendar/calendar'
import { itemsForDay } from './groupItems'
import { planDays } from './planDays'
import { addItem, newItem, updateItem } from './planOps'
import { sampleTrip } from './sampleTrip'
import { earliestTimes, offeredTime, overlaps } from './timing'
import { tripLegs } from './useLegs'

const DATE = sampleTrip.startDate
const cathedral = { ...newItem({ title: 'Lisbon Cathedral', type: 'sight', dayIndex: 0, coords: { lat: 38.7098, lng: -9.1326 }, travelMode: 'walk', visitMinutes: 45 }), id: 'cathedral' }
const added = addItem(sampleTrip.items, cathedral)
const legs = tripLegs(added, sampleTrip.bookings, DATE).map((l) => ({ ...l, route: null })).filter((l) => l.day === 0)
const first = (items = added) => itemsForDay(items, 0)
const plan = (items: typeof added) => planDays({ ...sampleTrip, items, today: '2026-12-26', pace: 'normal', rearrange: false }).days[0]!.stops

it('offers a time that the calendar and the planner agree with', () => {
  const time = offeredTime(earliestTimes(first(), legs, DATE).get('cathedral')!)
  const items = updateItem(added, 'cathedral', { time })
  const { entries } = calendarDays({ ...sampleTrip, items }, legs)[0]!
  expect(entries.filter((e) => !e.booking).every((e) => e.lanes === 1)).toBe(true)
  expect(entries.at(-1)?.title).toBe('Lisbon Cathedral')
  expect(overlaps(first(items), legs, DATE).size).toBe(0)
  const starts = plan(items).map((s) => s.start)
  expect(starts).toEqual(starts.toSorted((a, b) => a - b))
  expect(plan(items).some((s) => s.overlaps)).toBe(false)
})

it('says so everywhere when you choose a time that overlaps', () => {
  const items = updateItem(added, 'cathedral', { time: '13:50' })
  expect(overlaps(first(items), legs, DATE).get('cathedral')?.text).toMatch(/^Overlaps Lunch in Alfama, about 13:30 to 14:30$/)
  expect(calendarDays({ ...sampleTrip, items }, legs)[0]!.entries.find((e) => e.id === 'cathedral')?.overlaps).toMatch(/^Overlaps/)
  expect(plan(items).filter((s) => s.overlaps).map((s) => s.title)).toEqual(['Lisbon Cathedral'])
})
