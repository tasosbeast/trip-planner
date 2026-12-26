import type { Booking, BookingFile, TravelMode } from '../../lib/types'

export type FileChanges = { add: File[]; remove: BookingFile[] }

/** Unlike stops, a booking is only shown once it is really saved: people rely on it while travelling. */
export type BookingEditor = {
  /** Rejects when the booking is not saved. Returns the names of files that could not be added or removed. */
  save: (booking: Booking, isNew: boolean, files: FileChanges, /** The stop it takes the place of, whose payments move to it. */ instead?: string) => Promise<string[]>
  /** How you get to where the journey leaves. */
  setTransfer: (id: string, mode: TravelMode | null) => Promise<void>
  remove: (booking: Booking) => Promise<void>
  /** A short-lived address for opening a file. */
  fileUrl: (file: BookingFile) => Promise<string>
}
