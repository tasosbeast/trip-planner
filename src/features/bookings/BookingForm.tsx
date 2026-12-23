import { useState, type FormEvent } from 'react'
import { addDays } from '../../lib/dates'
import { webLink } from '../../lib/links'
import { moneyInput, parseMoney } from '../../lib/money'
import type { Booking, BookingFile, BookingKind, Coords } from '../../lib/types'
import { usePlaceSearch } from '../../services/usePlaceSearch'
import { checkFile, endLabels, FILE_ACCEPT, KIND_LABELS } from './bookingOps'
import type { FileChanges } from './editor'

type Props = {
  heading: string
  booking: Booking
  currency: string
  near: Coords | null
  /** Rejects when it could not be saved, which keeps the form open. */
  onSave: (booking: Booking, files: FileChanges) => Promise<void>
  onCancel: () => void
}

export function BookingForm({ heading, booking, currency, near, onSave, onCancel }: Props) {
  const isStay = booking.kind === 'stay'
  const [kind, setKind] = useState<BookingKind>(booking.kind)
  const [title, setTitle] = useState(booking.title)
  const [place, setPlace] = useState({ address: booking.address, coords: booking.coords })
  const [query, setQuery] = useState('')
  const [startDate, setStartDate] = useState(booking.startDate)
  const [endDate, setEndDate] = useState(booking.endDate)
  const [added, setAdded] = useState<File[]>([])
  const [removed, setRemoved] = useState<BookingFile[]>([])
  const [refused, setRefused] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const { places, isError } = usePlaceSearch(query, near)
  const ends = endLabels(kind)
  const kept = booking.files.filter((file) => !removed.includes(file))

  function chooseStart(date: string) {
    setStartDate(date)
    if (!date) return
    const earliest = isStay ? addDays(date, 1) : date
    // A day trip stays a day trip, and an end before the start is never what was meant.
    if (endDate < earliest || (!isStay && endDate === startDate)) setEndDate(earliest)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim() || null
    const costText = text('cost')
    const linkText = text('link')
    const cost = costText ? parseMoney(costText, currency) : null
    const link = linkText ? webLink(linkText) : null
    const startTime = text('startTime')
    const endTime = text('endTime')
    if (!title.trim()) return setError(isStay ? 'Give the place a name.' : 'Give the ticket a name, like the flight number.')
    if (!startDate || !endDate) return setError('Choose both dates.')
    if (isStay && endDate <= startDate) return setError('Check out must be at least one day after check in.')
    if (endDate < startDate) return setError(`“${ends.end}” is before “${ends.start}”.`)
    if (costText && cost === null) return setError('Write the cost as a plain amount, like 120 or 120,50.')
    if (linkText && !link) return setError('The link must be a web address, like hotel.com.')
    setBusy(true)
    setError(null)
    try {
      await onSave({
        ...booking, kind, title: title.trim(), startDate, startTime, endDate, endTime, ...place,
        from: text('from'), to: text('to'), bookingRef: text('bookingRef'), cost, link, notes: text('notes'),
      }, { add: added, remove: removed })
    } catch {
      setError('This was not saved. Check your connection, then try again.')
      setBusy(false)
    }
  }

  return (
    <form className="fields" onSubmit={submit} noValidate>
      <h2>{heading}</h2>
      {!isStay && (
        <label>
          Kind
          <select value={kind} onChange={(e) => setKind(e.target.value as BookingKind)}>
            {Object.entries(KIND_LABELS).filter(([k]) => k !== 'stay').map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
      )}
      <div className="name-search">
        <label>
          {isStay ? 'Hotel or place' : 'Name or number'}
          <input
            value={title}
            maxLength={200}
            autoFocus
            autoComplete="off"
            onChange={(e) => {
              setTitle(e.target.value)
              if (isStay) setQuery(e.target.value.trim())
            }}
          />
        </label>
        {query && places && places.length > 0 && (
          <ul className="place-results" aria-label="Places found">
            {places.map((found) => (
              <li key={found.id}>
                <button
                  type="button"
                  onClick={() => {
                    setTitle(found.name.slice(0, 200))
                    setPlace({ address: found.address.slice(0, 300) || null, coords: found.coords })
                    setQuery('')
                  }}
                >
                  <span>{found.name}</span>
                  {found.address && <small>{found.address}</small>}
                </button>
              </li>
            ))}
          </ul>
        )}
        {isStay && (
          <p className="form-note" role="status">
            {place.coords
              ? `On the map${place.address ? `: ${place.address}` : ''}`
              : isError ? 'Place search is not answering. You can still save the stay by name.' : 'Choose it from the search to see it on the map.'}
          </p>
        )}
      </div>
      {!isStay && (
        <div className="field-row">
          <label>From<input name="from" defaultValue={booking.from ?? ''} maxLength={200} /></label>
          <label>To<input name="to" defaultValue={booking.to ?? ''} maxLength={200} /></label>
        </div>
      )}
      <fieldset className="field-row">
        <legend>{ends.start}</legend>
        <label>Date<input type="date" value={startDate} onChange={(e) => chooseStart(e.target.value)} /></label>
        <label>Time<input name="startTime" type="time" defaultValue={booking.startTime ?? ''} /></label>
      </fieldset>
      <fieldset className="field-row">
        <legend>{ends.end}</legend>
        <label>Date<input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} /></label>
        <label>Time<input name="endTime" type="time" defaultValue={booking.endTime ?? ''} /></label>
      </fieldset>
      {!isStay && <p className="form-note">Use the local time at each place, as on the ticket.</p>}
      <div className="field-row">
        <label>Booking reference<input name="bookingRef" defaultValue={booking.bookingRef ?? ''} maxLength={200} autoComplete="off" /></label>
        <label>
          Cost, {currency}
          <input name="cost" inputMode="decimal" defaultValue={booking.cost === null ? '' : moneyInput(booking.cost, currency)} />
        </label>
      </div>
      <label>Link<input name="link" inputMode="url" defaultValue={booking.link ?? ''} maxLength={2000} /></label>
      <label>Notes<textarea name="notes" rows={2} defaultValue={booking.notes ?? ''} maxLength={4000} /></label>

      <div className="file-field">
        {(kept.length > 0 || added.length > 0) && (
          <ul className="file-list" aria-label="Files">
            {kept.map((file) => (
              <li key={file.id}>
                <span>{file.name}</span>
                <button type="button" className="link" aria-label={`Remove ${file.name}`} onClick={() => setRemoved([...removed, file])}>Remove</button>
              </li>
            ))}
            {added.map((file, i) => (
              <li key={`${i}${file.name}`}>
                <span>{file.name}</span>
                <button type="button" className="link" aria-label={`Remove ${file.name}`} onClick={() => setAdded(added.filter((f) => f !== file))}>Remove</button>
              </li>
            ))}
          </ul>
        )}
        <label className="button quiet file-button">
          Add files
          <input
            type="file"
            multiple
            accept={FILE_ACCEPT}
            onChange={(e) => {
              const files = [...(e.target.files ?? [])]
              setAdded([...added, ...files.filter((file) => !checkFile(file))])
              setRefused(files.flatMap((file) => checkFile(file) ?? []))
              e.target.value = ''
            }}
          />
        </label>
        <p className="form-note">PDF or photo, up to 10 MB each.</p>
        {refused.length > 0 && <p className="form-error" role="alert">{refused.join(' ')}</p>}
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="button quiet" onClick={onCancel}>Cancel</button>
        <button className="button primary" disabled={busy}>{busy ? 'Saving' : isStay ? 'Save stay' : 'Save ticket'}</button>
      </div>
    </form>
  )
}
