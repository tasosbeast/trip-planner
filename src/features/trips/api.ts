import { supabase } from '../../lib/supabase'
import type { Database } from '../../lib/database.types'
import { removeTripFiles } from './bookingsApi'
import type { DayChange } from '../plan/planOps'
import type { TripSummary } from '../../lib/types'

type Row = Database['public']['Tables']['trips']['Row']
export type TripInput = Pick<TripSummary, 'name' | 'startDate' | 'endDate' | 'currency' | 'budget'>

const fromRow = (row: Row): TripSummary => ({
  id: row.id,
  name: row.name,
  startDate: row.start_date,
  endDate: row.end_date,
  currency: row.currency,
  budget: row.budget,
  ownerId: row.owner_id,
})

export async function listTrips(): Promise<TripSummary[]> {
  const { data, error } = await supabase.from('trips').select('*, trip_members(count)').is('trip_members.left_at', null).order('start_date')
  if (error) throw error
  return data.map((row) => ({ ...fromRow(row), people: row.trip_members[0]?.count ?? 1 }))
}

export type Overview = {
  tripId: string
  stops: number
  flights: number
  /** Longitude and latitude, to about 10 km. */
  places: [number, number][]
  /** From and to, in the same way. */
  journeys: [number, number, number, number][]
}

export async function listOverviews(): Promise<Overview[]> {
  const { data, error } = await supabase.rpc('trip_overview')
  if (error) throw error
  return data.map((row) => ({
    tripId: row.trip_id, stops: row.stops, flights: row.flights,
    places: row.places as Overview['places'], journeys: row.journeys as Overview['journeys'],
  }))
}

/** null when the trip does not exist or this person may not see it. */
export async function getTrip(id: string): Promise<TripSummary | null> {
  const { data, error } = await supabase.from('trips').select().eq('id', id).maybeSingle()
  // 22P02: the address does not contain a valid id.
  if (error?.code === '22P02') return null
  if (error) throw error
  return data && fromRow(data)
}

export async function createTrip(input: TripInput): Promise<TripSummary> {
  const { data, error } = await supabase.rpc('create_trip', {
    name: input.name,
    start_date: input.startDate,
    end_date: input.endDate,
    currency: input.currency,
    ...(input.budget === null ? {} : { budget: input.budget }),
  })
  if (error) throw error
  return fromRow(data as Row)
}

export async function updateTrip(id: string, input: TripInput): Promise<TripSummary> {
  const { data, error } = await supabase
    .from('trips')
    .update({
      name: input.name,
      start_date: input.startDate,
      end_date: input.endDate,
      currency: input.currency,
      budget: input.budget,
    })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return fromRow(data)
}

/** Only the budget, so nothing else someone is changing is put back. */
export async function setBudget(id: string, budget: number | null): Promise<TripSummary> {
  const { data, error } = await supabase.from('trips').update({ budget }).eq('id', id).select().single()
  if (error) throw error
  return fromRow(data)
}

export async function changeDays(id: string, { at, by }: DayChange): Promise<void> {
  const { error } = await supabase.rpc(by > 0 ? 'insert_day' : 'remove_empty_day', { trip: id, at_day: at })
  if (error) throw error
}

export async function deleteTrip(id: string): Promise<void> {
  // First, because access to the files ends with the trip.
  await removeTripFiles(id)
  // Selecting the deleted row turns a delete that access rules ignored into an error.
  const { error } = await supabase.from('trips').delete().eq('id', id).select('id').single()
  if (error) throw error
}
