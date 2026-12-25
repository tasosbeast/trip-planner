import type { Database } from '../../lib/database.types'
import { parseStored } from '../../lib/hours'
import { supabase } from '../../lib/supabase'
import type { ItemType, PlanItem, TravelMode } from '../../lib/types'
import type { ItemPatch } from '../plan/editor'
import type { Arrangement } from '../plan/planOps'

export type ItemRow = Database['public']['Tables']['items']['Row']
type Insert = Database['public']['Tables']['items']['Insert']

export const itemFromRow = (row: ItemRow): PlanItem => ({
  id: row.id,
  type: row.type as ItemType,
  title: row.title,
  dayIndex: row.day_index,
  position: row.position,
  time: row.time?.slice(0, 5) ?? null,
  visitMinutes: row.visit_minutes,
  travelMode: row.travel_mode as TravelMode | null,
  address: row.address,
  coords: row.lat !== null && row.lng !== null ? { lat: row.lat, lng: row.lng } : null,
  hours: parseStored(row.opening_hours),
  notes: row.notes,
  link: row.link,
  bookingRef: row.booking_ref,
  plannedCost: row.planned_cost,
})

/** Only the fields present in the patch, so two people editing different fields do not clash. */
function toRow(patch: ItemPatch) {
  const { visitMinutes, travelMode, coords, bookingRef, plannedCost, hours, ...same } = patch
  return {
    ...same,
    ...(visitMinutes !== undefined && { visit_minutes: visitMinutes }),
    ...(travelMode !== undefined && { travel_mode: travelMode }),
    ...(coords !== undefined && { lat: coords?.lat ?? null, lng: coords?.lng ?? null }),
    ...(bookingRef !== undefined && { booking_ref: bookingRef }),
    ...(hours !== undefined && { opening_hours: hours }),
    ...(plannedCost !== undefined && { planned_cost: plannedCost }),
  }
}

export async function listItems(tripId: string): Promise<PlanItem[]> {
  const { data, error } = await supabase.from('items').select().eq('trip_id', tripId).order('position')
  if (error) throw error
  return data.map(itemFromRow)
}

export async function insertItem(tripId: string, item: PlanItem): Promise<void> {
  const { id, dayIndex, position, ...rest } = item
  void position // The database puts a new stop last in its day, so the required type is loosened.
  const row = { ...toRow(rest), id, trip_id: tripId, day_index: dayIndex } as Insert
  const { error } = await supabase.from('items').insert(row)
  if (error) throw error
}

export async function saveItem(id: string, patch: ItemPatch): Promise<void> {
  const { error } = await supabase.from('items').update(toRow(patch)).eq('id', id).select('id').single()
  if (error) throw error
}

export async function deleteItem(id: string): Promise<void> {
  const { error } = await supabase.from('items').delete().eq('id', id)
  if (error) throw error
}

export async function arrangeStops(tripId: string, places: Arrangement[]): Promise<void> {
  const { error } = await supabase.rpc('arrange_items', {
    trip: tripId,
    places: places.map((p) => ({ id: p.id, day: p.dayIndex, position: p.position, mode: p.travelMode })),
  })
  if (error) throw error
}

export async function moveItemTo(id: string, toDay: number | null, beforeId: string | null): Promise<void> {
  const { error } = await supabase.rpc('move_item', {
    // The generated types do not know these arguments may be null.
    item: id, to_day: toDay as number, before_item: beforeId as string,
  })
  if (error) throw error
}
