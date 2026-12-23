import { useState } from 'react'
import { formatDay } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import type { Booking, BookingFile } from '../../lib/types'
import { directionsUrl } from '../plan/travel'
import { endLabels, flightStatusUrl, KIND_LABELS } from './bookingOps'
import type { BookingEditor } from './editor'

type Props = {
  booking: Booking
  currency: string
  editor?: BookingEditor | undefined
  onEdit: () => void
  onClose: () => void
}

const day = (date: string) => formatDay(date, { weekday: 'short', day: 'numeric', month: 'long' }).replace(',', '')

export function BookingDetails({ booking, currency, editor, onEdit, onClose }: Props) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ends = endLabels(booking.kind)
  const status = flightStatusUrl(booking)
  const route = [booking.from, booking.to].filter(Boolean).join(' to ')

  async function open(file: BookingFile) {
    if (!editor) return
    setError(null)
    // Opened before waiting for the address, or the browser would block it as a pop-up.
    const tab = window.open('', '_blank')
    if (tab) tab.opener = null
    try {
      const url = await editor.fileUrl(file)
      if (tab) tab.location.replace(url)
      else window.location.assign(url)
    } catch {
      tab?.close()
      setError(`${file.name} did not open. Check your connection, then try again.`)
    }
  }

  async function remove() {
    if (!editor) return
    setBusy(true)
    setError(null)
    try {
      await editor.remove(booking)
      onClose()
    } catch {
      setError('This was not removed. Check your connection, then try again.')
      setBusy(false)
    }
  }

  return (
    <div className="fields booking-details">
      <div>
        <p>{KIND_LABELS[booking.kind]}</p>
        <h2>{booking.title}</h2>
        {route && <p>{route}</p>}
        {booking.address && <p>{booking.address}</p>}
      </div>
      <dl>
        <div><dt>{ends.start}</dt><dd>{day(booking.startDate)}{booking.startTime && `, ${booking.startTime}`}</dd></div>
        <div><dt>{ends.end}</dt><dd>{day(booking.endDate)}{booking.endTime && `, ${booking.endTime}`}</dd></div>
        {booking.bookingRef && <div><dt>Booking reference</dt><dd className="ref">{booking.bookingRef}</dd></div>}
        {booking.cost !== null && <div><dt>Cost</dt><dd>{formatMoney(booking.cost, currency)}</dd></div>}
      </dl>
      {booking.notes && <p className="booking-notes">{booking.notes}</p>}
      {booking.files.length > 0 && (
        <ul className="file-list" aria-label="Files">
          {booking.files.map((file) => (
            <li key={file.id}>
              <span>{file.name}</span>
              {editor && <button type="button" className="link" aria-label={`Open ${file.name}`} onClick={() => void open(file)}>Open</button>}
            </li>
          ))}
        </ul>
      )}
      {booking.files.length > 0 && !editor && <p className="form-note">Files open only with a connection.</p>}
      {(booking.coords || booking.link || status) && (
        <div className="stop-actions">
          {booking.coords && <a href={directionsUrl(null, booking.coords, null)} target="_blank" rel="noreferrer">Directions</a>}
          {status && <a href={status} target="_blank" rel="noreferrer">Check flight status</a>}
          {booking.link && <a href={booking.link} target="_blank" rel="noreferrer">Website</a>}
        </div>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {confirming ? (
        <>
          <p>{booking.files.length > 0 ? 'Remove this and its files for everyone?' : 'Remove this for everyone?'} This cannot be undone.</p>
          <div className="actions">
            <button type="button" className="button quiet" autoFocus onClick={() => setConfirming(false)}>Keep it</button>
            <button type="button" className="button danger" disabled={busy} onClick={() => void remove()}>Remove booking</button>
          </div>
        </>
      ) : (
        <div className="actions">
          {editor && <button type="button" className="button quiet" onClick={() => setConfirming(true)}>Remove</button>}
          {editor && <button type="button" className="button quiet" onClick={onEdit}>Edit</button>}
          <button type="button" className="button primary" autoFocus onClick={onClose}>Close</button>
        </div>
      )}
    </div>
  )
}
