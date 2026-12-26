import { supabase } from '../../lib/supabase'
import type { Category, Expense, Payment } from './settleUp'

export type Money = { expenses: Expense[]; payments: Payment[] }

/** Newest first. */
export async function loadMoney(tripId: string): Promise<Money> {
  const [expenses, payments] = await Promise.all([
    supabase.from('expenses').select('*, expense_splits(user_id, share)').eq('trip_id', tripId)
      .order('spent_on', { ascending: false }).order('created_at', { ascending: false }),
    supabase.from('settlements').select().eq('trip_id', tripId)
      .order('paid_on', { ascending: false }).order('created_at', { ascending: false }),
  ])
  if (expenses.error) throw expenses.error
  if (payments.error) throw payments.error
  return {
    expenses: expenses.data.map((row) => ({
      id: row.id, title: row.title, category: row.category as Category, amount: row.amount, date: row.spent_on, paidBy: row.paid_by,
      shares: row.expense_splits.map((s) => ({ userId: s.user_id, amount: s.share })), itemId: row.item_id, bookingId: row.booking_id, settles: row.settles,
    })),
    payments: payments.data.map((row) => ({ id: row.id, from: row.from_user, to: row.to_user, amount: row.amount, date: row.paid_on })),
  }
}

export async function saveExpense(tripId: string, e: Expense): Promise<void> {
  const { error } = await supabase.rpc('save_expense', {
    expense: e.id, trip: tripId, title: e.title, category: e.category, amount: e.amount, spent_on: e.date, paid_by: e.paidBy,
    shares: e.shares.map((s) => ({ user: s.userId, share: s.amount })), settles: e.settles,
    ...(e.itemId && { item: e.itemId }), ...(e.bookingId && { booking: e.bookingId }),
  })
  if (error) throw error
}

export async function deleteExpense(id: string): Promise<void> {
  const { error } = await supabase.from('expenses').delete().eq('id', id)
  if (error) throw error
}

export async function savePayment(tripId: string, p: Payment): Promise<void> {
  const { error } = await supabase.from('settlements')
    .insert({ id: p.id, trip_id: tripId, from_user: p.from, to_user: p.to, amount: p.amount, paid_on: p.date })
  if (error) throw error
}

export async function deletePayment(id: string): Promise<void> {
  const { error } = await supabase.from('settlements').delete().eq('id', id)
  if (error) throw error
}
