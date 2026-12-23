import { addDays, tripDays } from '../../lib/dates'
import type { Trip } from '../../lib/types'
import { CATEGORIES, type Category, type Expense } from './settleUp'

/** Something in the plan with a cost, and whether an expense was recorded for it. */
export type Planned = { key: string; itemId: string | null; bookingId: string | null; title: string; amount: number; category: Category; date: string; done: boolean }
export type Line = { key: string; spent: number; planned: number }
type Plan = Pick<Trip, 'startDate' | 'endDate' | 'items' | 'bookings'>

/** Costs of stops on a day and of bookings. Ideas do not count until they have a day. */
export function plannedCosts(trip: Plan, expenses: Expense[]): Planned[] {
  const paid = new Set(expenses.flatMap((e) => [e.itemId, e.bookingId]))
  return [
    ...trip.bookings.flatMap((b): Planned[] => (b.cost
      ? [{ key: b.id, itemId: null, bookingId: b.id, title: b.title, amount: b.cost, category: b.kind === 'stay' ? 'stay' : 'transport', date: b.startDate, done: paid.has(b.id) }]
      : [])),
    ...trip.items.flatMap((i): Planned[] => (i.plannedCost && i.dayIndex !== null
      ? [{ key: i.id, itemId: i.id, bookingId: null, title: i.title, amount: i.plannedCost, category: i.type, date: addDays(trip.startDate, i.dayIndex), done: paid.has(i.id) }]
      : [])),
  ].sort((a, b) => a.date.localeCompare(b.date))
}

/** Money spent and money still planned. A planned cost stops counting once its expense is recorded. */
export function overview(trip: Plan, expenses: Expense[]) {
  const open = plannedCosts(trip, expenses).filter((p) => !p.done)
  const sum = (list: { amount: number }[]) => list.reduce((total, { amount }) => total + amount, 0)
  const period = (date: string) => (date < trip.startDate ? 'before' : date > trip.endDate ? 'after' : date)
  const lines = (keys: string[], spentKey: (e: Expense) => string, plannedKey: (p: Planned) => string): Line[] =>
    keys
      .map((key) => ({ key, spent: sum(expenses.filter((e) => spentKey(e) === key)), planned: sum(open.filter((p) => plannedKey(p) === key)) }))
      .filter((l) => l.spent > 0 || l.planned > 0)
  return {
    spent: sum(expenses),
    planned: sum(open),
    open,
    byCategory: lines(Object.keys(CATEGORIES), (e) => e.category, (p) => p.category),
    byDay: lines(['before', ...tripDays(trip.startDate, trip.endDate), 'after'], (e) => period(e.date), (p) => period(p.date)),
  }
}
