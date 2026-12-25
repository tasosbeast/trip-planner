import { supabase } from '../../lib/supabase'
import type { Trip } from '../../lib/types'
import { bookingFromRow, type BookingRow } from '../trips/bookingsApi'
import { itemFromRow, type ItemRow } from '../trips/itemsApi'

/** What the database keeps to itself, so none of it is ever sent. */
const NOT_SENT = { created_at: '', updated_at: '', trip_id: '', notes: null, link: null, booking_ref: null }
type Sent = {
  name: string
  start_date: string
  end_date: string
  items: Omit<ItemRow, keyof typeof NOT_SENT | 'opening_hours' | 'planned_cost'>[]
  bookings: Omit<BookingRow, keyof typeof NOT_SENT | 'cost' | 'booking_files'>[]
}

/** The secret goes after the #, which browsers never send to a server or to other sites. */
export async function createViewLink(tripId: string): Promise<string> {
  const { data, error } = await supabase.rpc('create_view_link', { trip: tripId })
  if (error) throw error
  return `${window.location.origin}/view#${data}`
}

export async function revokeViewLink(tripId: string): Promise<void> {
  const { error } = await supabase.rpc('revoke_view_link', { trip: tripId })
  if (error) throw error
}

/** Whether a link is out. Only the owner gets an answer. */
export async function hasViewLink(tripId: string): Promise<boolean> {
  const { data, error } = await supabase.from('trip_view_links').select('created_at').eq('trip_id', tripId).maybeSingle()
  if (error) throw error
  return data !== null
}

/** The trip as someone with the link sees it, or null when the link does not work. */
export async function viewTrip(token: string): Promise<Trip | null> {
  const { data, error } = await supabase.rpc('view_trip', { token })
  if (error) throw error
  if (!data) return null
  const sent = data as unknown as Sent
  return {
    // The currency is never seen, as no amounts are sent.
    id: 'view', ownerId: '', currency: 'EUR', budget: null, skippedMeals: [],
    name: sent.name, startDate: sent.start_date, endDate: sent.end_date,
    items: sent.items.map((row) => itemFromRow({ ...row, ...NOT_SENT, opening_hours: null, planned_cost: null })),
    bookings: sent.bookings.map((row) => bookingFromRow({ ...row, ...NOT_SENT, cost: null, booking_files: [] })),
  }
}
