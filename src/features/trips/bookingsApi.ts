import type { Database } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'
import type { Booking, BookingFile, BookingKind, TravelMode } from '../../lib/types'
import { loadMoney, saveExpense } from '../budget/api'
import { storedFile } from '../bookings/bookingOps'
import type { BookingEditor, FileChanges } from '../bookings/editor'

export type BookingRow = Database['public']['Tables']['bookings']['Row'] & { booking_files: FileRow[] }
type FileRow = Pick<Database['public']['Tables']['booking_files']['Row'], 'id' | 'path' | 'name' | 'size'>

const BUCKET = 'trip-files'
const LINK_SECONDS = 300

export const bookingFromRow = (row: BookingRow): Booking => ({
  id: row.id,
  kind: row.kind as BookingKind,
  title: row.title,
  startDate: row.start_date,
  startTime: row.start_time?.slice(0, 5) ?? null,
  endDate: row.end_date,
  endTime: row.end_time?.slice(0, 5) ?? null,
  from: row.from_place,
  to: row.to_place,
  fromCoords: row.from_lat !== null && row.from_lng !== null ? { lat: row.from_lat, lng: row.from_lng } : null,
  toCoords: row.to_lat !== null && row.to_lng !== null ? { lat: row.to_lat, lng: row.to_lng } : null,
  transferMode: row.transfer_mode as TravelMode | null,
  address: row.address,
  coords: row.lat !== null && row.lng !== null ? { lat: row.lat, lng: row.lng } : null,
  bookingRef: row.booking_ref,
  cost: row.cost,
  link: row.link,
  notes: row.notes,
  files: row.booking_files,
})

const toRow = (b: Booking) => ({
  kind: b.kind, title: b.title,
  start_date: b.startDate, start_time: b.startTime, end_date: b.endDate, end_time: b.endTime,
  from_place: b.from, to_place: b.to, address: b.address, lat: b.coords?.lat ?? null, lng: b.coords?.lng ?? null,
  from_lat: b.fromCoords?.lat ?? null, from_lng: b.fromCoords?.lng ?? null, to_lat: b.toCoords?.lat ?? null, to_lng: b.toCoords?.lng ?? null,
  booking_ref: b.bookingRef, cost: b.cost, link: b.link, notes: b.notes,
})

export async function listBookings(tripId: string): Promise<Booking[]> {
  const { data, error } = await supabase
    .from('bookings')
    .select('*, booking_files(id, path, name, size)')
    .eq('trip_id', tripId)
    .order('created_at', { referencedTable: 'booking_files' })
  if (error) throw error
  return data.map(bookingFromRow)
}

async function removeStored(paths: string[]) {
  if (paths.length === 0) return
  const { error } = await supabase.storage.from(BUCKET).remove(paths)
  if (error) throw error
}

async function attach(tripId: string, bookingId: string, file: File) {
  const { type, ...stored } = storedFile(tripId, file)
  // Rewrapped with a known type, because browsers leave some photo types blank.
  const { error } = await supabase.storage.from(BUCKET).upload(stored.path, new File([file], 'file', { type }), { contentType: type })
  if (error) throw error
  const { error: rowError } = await supabase.from('booking_files').insert({ ...stored, booking_id: bookingId, trip_id: tripId })
  if (rowError) {
    await removeStored([stored.path]).catch(() => {})
    throw rowError
  }
}

async function detach(file: BookingFile) {
  await removeStored([file.path])
  const { error } = await supabase.from('booking_files').delete().eq('id', file.id)
  if (error) throw error
}

async function save(tripId: string, booking: Booking, isNew: boolean, { add, remove }: FileChanges, instead?: string): Promise<string[]> {
  const payments = instead ? (await loadMoney(tripId)).expenses.filter((e) => e.itemId === instead) : []
  const table = supabase.from('bookings')
  const { error } = isNew
    ? await table.insert({ ...toRow(booking), id: booking.id, trip_id: tripId })
    : await table.update(toRow(booking)).eq('id', booking.id).select('id').single()
  if (error) throw error
  try {
    // Otherwise what was paid for the stop would count as still to be paid.
    for (const payment of payments) await saveExpense(tripId, { ...payment, itemId: null, bookingId: booking.id })
  } catch (error) {
    // Back to how it was, so it can be tried again.
    for (const payment of payments) await saveExpense(tripId, payment).catch(() => {})
    await removeBooking(booking).catch(() => {})
    throw error
  }
  const work = [...remove.map((f) => ({ name: f.name, run: () => detach(f) })), ...add.map((f) => ({ name: f.name, run: () => attach(tripId, booking.id, f) }))]
  const results = await Promise.allSettled(work.map(({ run }) => run()))
  return work.flatMap(({ name }, i) => (results[i]?.status === 'rejected' ? [name] : []))
}

/** Files go first: once the row is gone, nothing would say they exist. */
async function removeBooking(booking: Booking) {
  await removeStored(booking.files.map((f) => f.path))
  const { error } = await supabase.from('bookings').delete().eq('id', booking.id).select('id').single()
  if (error) throw error
}

export async function removeTripFiles(tripId: string) {
  const bucket = supabase.storage.from(BUCKET)
  for (;;) {
    const { data, error } = await bucket.list(tripId, { limit: 1000 })
    if (error) throw error
    if (data.length === 0) return
    const { data: gone, error: removeError } = await bucket.remove(data.map((f) => `${tripId}/${f.name}`))
    if (removeError) throw removeError
    if (gone.length === 0) throw new Error('Trip files could not be removed')
  }
}

/** Changes on the server; `reload` brings the screen up to date before each call returns. */
export function bookingEditor(tripId: string, reload: () => Promise<unknown>): BookingEditor {
  return {
    save: async (booking, isNew, files, instead) => {
      const failed = await save(tripId, booking, isNew, files, instead)
      await reload()
      return failed
    },
    setTransfer: async (id, mode) => {
      const { error } = await supabase.from('bookings').update({ transfer_mode: mode }).eq('id', id).select('id').single()
      if (error) throw error
      await reload()
    },
    remove: async (booking) => {
      await removeBooking(booking)
      await reload()
    },
    fileUrl: async (file) => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(file.path, LINK_SECONDS)
      if (error) throw error
      return data.signedUrl
    },
  }
}
