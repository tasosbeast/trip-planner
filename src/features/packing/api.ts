import { supabase } from '../../lib/supabase'
import type { Thing } from './packing'

/** In the order they were added. */
export async function listPacking(tripId: string): Promise<Thing[]> {
  const { data, error } = await supabase
    .from('packing_items').select('id, title, assigned_to, packed').eq('trip_id', tripId).order('created_at').order('id')
  if (error) throw error
  return data.map((row) => ({ id: row.id, title: row.title, who: row.assigned_to, packed: row.packed }))
}

export async function addThing(tripId: string, { id, title, who, packed }: Thing): Promise<void> {
  const { error } = await supabase.from('packing_items').insert({ id, trip_id: tripId, title, assigned_to: who, packed })
  if (error) throw error
}

export async function changeThing(id: string, { who, packed }: Partial<Pick<Thing, 'who' | 'packed'>>): Promise<void> {
  const patch = { ...(who !== undefined && { assigned_to: who }), ...(packed !== undefined && { packed }) }
  // Fails when someone else has just removed it.
  const { error } = await supabase.from('packing_items').update(patch).eq('id', id).select('id').single()
  if (error) throw error
}

export async function removeThing(id: string): Promise<void> {
  const { error } = await supabase.from('packing_items').delete().eq('id', id)
  if (error) throw error
}
