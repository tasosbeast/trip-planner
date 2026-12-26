import { addDays, tripDays } from '../../lib/dates'
import type { Trip } from '../../lib/types'
import { CATEGORIES, type Category, type Expense } from './settleUp'

/** Something in the plan with a cost, and what is still to be paid of it. */
export type Planned = { key: string; itemId: string | null; bookingId: string | null; title: string; /** The whole cost. */ cost: number; /** Still to be paid. */ amount: number; category: Category; date: string }
export type Line = { key: string; spent: number; planned: number }
type Plan = Pick<Trip, 'startDate' | 'endDate' | 'items' | 'bookings'>

/** What is left of a cost after its deposits. A full payment ends it, whatever the amounts come to. */
function toPay(id: string, cost: number, expenses: Expense[]): number {
  const payments = expenses.filter((e) => e.itemId === id || e.bookingId === id)
  if (payments.some((e) => e.settles)) return 0
  return Math.max(0, cost - payments.reduce((total, { amount }) => total + amount, 0))
}

/** Costs of stops on a day and of bookings. Ideas do not count until they have a day. */
export function plannedCosts(trip: Plan, expenses: Expense[]): Planned[] {
  return [
    ...trip.bookings.flatMap((b): Planned[] => (b.cost
      ? [{ key: b.id, itemId: null, bookingId: b.id, title: b.title, cost: b.cost, amount: toPay(b.id, b.cost, expenses), category: b.kind === 'stay' ? 'stay' : 'transport', date: b.startDate }]
      : [])),
    ...trip.items.flatMap((i): Planned[] => (i.plannedCost && i.dayIndex !== null
      ? [{ key: i.id, itemId: i.id, bookingId: null, title: i.title, cost: i.plannedCost, amount: toPay(i.id, i.plannedCost, expenses), category: i.type, date: addDays(trip.startDate, i.dayIndex) }]
      : [])),
  ].sort((a, b) => a.date.localeCompare(b.date))
}

/** Money spent and money still planned. What is paid of a planned cost no longer counts as planned. */
export function overview(trip: Plan, expenses: Expense[]) {
  const open = plannedCosts(trip, expenses).filter((p) => p.amount > 0)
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
