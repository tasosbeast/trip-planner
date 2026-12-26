import { useState } from 'react'
import type { Booking, Coords, Trip } from '../../lib/types'
import { Dialog } from '../../ui/Dialog'
import { Toast } from '../../ui/Toast'
import { BookingDetails } from './BookingDetails'
import { BookingForm } from './BookingForm'
import type { BookingEditor } from './editor'

export type OpenBooking = { mode: 'view'; id: string } | { mode: 'edit'; booking: Booking; isNew: boolean; /** The stop it takes the place of once saved. */ instead?: string }

type Props = {
  trip: Trip
  near: Coords | null
  open: OpenBooking | null
  onOpen: (open: OpenBooking | null) => void
  /** The stop can go, now that its stay is saved. */
  onReplaced?: (stopId: string) => void
  editor?: BookingEditor | undefined
  readOnly?: boolean
}

export function BookingDialogs({ trip, near, open, onOpen, onReplaced, editor, readOnly = false }: Props) {
  const [notUploaded, setNotUploaded] = useState<string[]>([])
  const close = () => onOpen(null)
  const viewed = open?.mode === 'view' ? trip.bookings.find((b) => b.id === open.id) : undefined

  return (
    <>
      {viewed && (
        <Dialog key="view" label={viewed.title} onClose={close}>
          <BookingDetails
            booking={viewed}
            currency={trip.currency}
            editor={readOnly ? undefined : editor}
            onEdit={() => onOpen({ mode: 'edit', booking: viewed, isNew: false })}
            onClose={close}
          />
        </Dialog>
      )}
      {open?.mode === 'edit' && editor && (
        <Dialog key="edit" label={heading(open.booking, open.isNew)} onClose={close}>
          <BookingForm
            heading={heading(open.booking, open.isNew)}
            booking={open.booking}
            isNew={open.isNew}
            tripStart={trip.startDate}
            tripEnd={trip.endDate}
            currency={trip.currency}
            near={near}
            onCancel={close}
            onSave={async (booking, files) => {
              setNotUploaded(await editor.save(booking, open.isNew, files, open.instead))
              if (open.instead) onReplaced?.(open.instead)
              close()
            }}
          />
        </Dialog>
      )}
      {notUploaded.length > 0 && (
        <Toast onClose={() => setNotUploaded([])}>
          The booking is saved, but not the change to {notUploaded.join(', ')}. Edit the booking to try again. One person can keep 100 files, up to 100 MB together.
        </Toast>
      )}
    </>
  )
}

function heading({ kind }: Booking, isNew: boolean) {
  const thing = kind === 'stay' ? 'stay' : 'ticket'
  return isNew ? `New ${thing}` : `Edit ${thing}`
}
