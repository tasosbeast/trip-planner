import { distanceKm } from '../../lib/geo'
import { addDays } from '../../lib/dates'
import type { Coords, PlanItem, TravelMode } from '../../lib/types'
import { itemsForDay } from './groupItems'

const WALKABLE_KM = 1.5

export function newItem(values: Partial<PlanItem> & { title: string }): PlanItem {
  return {
    id: crypto.randomUUID(), type: 'other', dayIndex: null, position: 0, time: null, travelMode: null, coords: null,
    address: null, notes: null, plannedCost: null, visitMinutes: null, hours: null, link: null, bookingRef: null,
    ...values,
  }
}

export function addItem(items: PlanItem[], item: PlanItem): PlanItem[] {
  return [...items, { ...item, position: itemsForDay(items, item.dayIndex).length }]
}

export function updateItem(items: PlanItem[], id: string, patch: Partial<PlanItem>): PlanItem[] {
  return items.map((i) => (i.id === id ? { ...i, ...patch } : i))
}

export function removeItem(items: PlanItem[], id: string): PlanItem[] {
  return items.filter((i) => i.id !== id)
}

/**
 * Puts a stop before another, or at the end of the day when beforeId is null.
 * Mirrors move_item in the database. Returns the same list when nothing changes.
 */
export function moveItem(items: PlanItem[], id: string, toDay: number | null, beforeId: string | null): PlanItem[] {
  const item = items.find((i) => i.id === id)
  if (!item || beforeId === id) return items
  const target = itemsForDay(items, toDay).filter((i) => i.id !== id)
  const at = target.findIndex((i) => i.id === beforeId)
  target.splice(at < 0 ? target.length : at, 0, item)
  const order = new Map(target.map((i, position) => [i.id, position]))
  if (item.dayIndex === toDay && itemsForDay(items, toDay).every((i, n) => order.get(i.id) === n)) return items
  const left = item.dayIndex === toDay ? [] : itemsForDay(items, item.dayIndex).filter((i) => i.id !== id)
  left.forEach((i, position) => order.set(i.id, position))
  return items.map((i) => {
    const position = order.get(i.id)
    if (position === undefined) return i
    return { ...i, position, dayIndex: i.id === id ? toDay : i.dayIndex }
  })
}

export type Arrangement = Pick<PlanItem, 'id' | 'dayIndex' | 'position' | 'travelMode'>

/** Places many stops at once. Mirrors arrange_items in the database. */
export function arrangeItems(items: PlanItem[], places: Arrangement[]): PlanItem[] {
  const to = new Map(places.map((p) => [p.id, p]))
  const placed = items.map((i) => ({ ...i, ...to.get(i.id) }))
  const days = [...new Set(placed.map((i) => i.dayIndex))]
  const order = new Map(days.flatMap((day) => itemsForDay(placed, day).map((i, position) => [i.id, position] as const)))
  return placed.map((i) => ({ ...i, position: order.get(i.id) ?? i.position }))
}

/** One empty day more (by 1) or less (by -1). Mirrors insert_day and remove_empty_day in the database. */
export type DayChange = { at: number; by: 1 | -1 }

/** For anything that is kept by day. */
export function shiftDays<T extends { dayIndex: number | null }>(list: T[], { at, by }: DayChange): T[] {
  const first = by > 0 ? at : at + 1
  return list.map((x) => (x.dayIndex !== null && x.dayIndex >= first ? { ...x, dayIndex: x.dayIndex + by } : x))
}

/** Before the first day the trip starts earlier, so no other date changes. */
export function shiftDates<T extends { startDate: string; endDate: string }>(trip: T, { at, by }: DayChange): T {
  return at === 0 ? { ...trip, startDate: addDays(trip.startDate, -by) } : { ...trip, endDate: addDays(trip.endDate, by) }
}

/** Walking when it is close; otherwise the traveller decides. */
export function suggestMode(from: Coords | null, to: Coords | null): TravelMode | null {
  return from && to && distanceKm(from, to) <= WALKABLE_KM ? 'walk' : null
}
