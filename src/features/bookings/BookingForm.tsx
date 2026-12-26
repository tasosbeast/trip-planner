import { useRef, useState, type FormEvent } from 'react'
import { loadAirports } from '../../lib/airports'
import { addDays } from '../../lib/dates'
import { findGoogleLink } from '../../lib/googleLink'
import { webLink } from '../../lib/links'
import { moneyInput, parseMoney } from '../../lib/money'
import type { Booking, BookingFile, BookingKind, Coords } from '../../lib/types'
import { whyNotSaved } from '../../lib/whyNotSaved'
import { pdfText } from '../../services/pdfText'
import { checkFile, endLabels, FILE_ACCEPT, KIND_LABELS } from './bookingOps'
import type { FileChanges } from './editor'
import { TimeInput } from '../../ui/TimeInput'
import { PlaceField } from './PlaceField'
import { readStay, readTickets, type Found } from './readTicket'

type Props = {
  heading: string
  booking: Booking
  isNew: boolean
  tripStart: string
  tripEnd: string
  currency: string
  near: Coords | null
  /** Rejects when it could not be saved, which keeps the form open. */
  onSave: (booking: Booking, files: FileChanges) => Promise<void>
  onCancel: () => void
}

const isPdf = (file: File) => file.name.toLowerCase().endsWith('.pdf')

export function BookingForm({ heading, booking, isNew, tripStart, tripEnd, currency, near, onSave, onCancel }: Props) {
  const isStay = booking.kind === 'stay'
  const [draft, setDraft] = useState(booking)
  const [added, setAdded] = useState<File[]>([])
  const [removed, setRemoved] = useState<BookingFile[]>([])
  const [refused, setRefused] = useState<string[]>([])
  const [reading, setReading] = useState<string | null>(null)
  const [found, setFound] = useState<{ file: string; tickets: Found[]; used: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  /** What the person typed or chose, which reading a file must never replace. */
  const touched = useRef(new Set<keyof Booking>())
  const { kind, startDate, endDate } = draft
  const ends = endLabels(kind)
  const kept = booking.files.filter((file) => !removed.includes(file))
  const isFlight = kind === 'flight'

  function change(patch: Partial<Booking>) {
    Object.keys(patch).forEach((key) => touched.current.add(key as keyof Booking))
    setDraft((now) => ({ ...now, ...patch }))
  }

  function fill(ticket: Found) {
    setDraft((now) => {
      const free = Object.entries(ticket).filter(([key]) => {
        const field = key as keyof Booking
        return !touched.current.has(field) && (isNew || !booking[field])
      })
      return { ...now, ...Object.fromEntries(free) }
    })
  }

  async function read(file: File) {
    setReading(file.name)
    setFound(null)
    try {
      const text = await pdfText(file)
      const tickets = isStay
        ? [readStay(text, tripStart, tripEnd)].filter((s) => Object.keys(s).length > 0)
        : isFlight ? readTickets(text, await loadAirports(), tripStart, tripEnd) : []
      setFound({ file: file.name, tickets, used: 0 })
      if (tickets[0]) fill(tickets[0])
    } catch {
      setFound({ file: file.name, tickets: [], used: 0 })
    } finally {
      setReading(null)
    }
  }

  function chooseFiles(files: File[]) {
    const good = files.filter((file) => !checkFile(file))
    setAdded([...added, ...good])
    setRefused(files.flatMap((file) => checkFile(file) ?? []))
    const first = good.find(isPdf)
    if (first && (isStay || isFlight)) void read(first)
  }

  function chooseStart(date: string) {
    const earliest = date && (isStay ? addDays(date, 1) : date)
    // A day trip stays a day trip, and an end before the start is never what was meant.
    const moveEnd = date && (endDate < earliest || (!isStay && endDate === startDate))
    change({ startDate: date, ...(moveEnd && { endDate: earliest }) })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim() || null
    const costText = text('cost')
    const linkText = text('link')
    const cost = costText ? parseMoney(costText, currency) : null
    const link = linkText ? webLink(linkText) : null
    const tidy = (value: string | null) => value?.trim() || null
    if (!draft.title.trim()) return setError(isStay ? 'Give the place a name.' : 'Give the ticket a name, like the flight number.')
    // Otherwise the link would be its name everywhere, and the place on no map.
    if ([isStay ? draft.title : null, draft.from, draft.to].some((name) => name && findGoogleLink(name))) return setError('Choose the place under the link you pasted, or write its name instead.')
    if (!startDate || !endDate) return setError('Choose both dates.')
    if (isStay && endDate <= startDate) return setError('Check out must be at least one day after check in.')
    if (endDate < startDate) return setError(`“${ends.end}” is before “${ends.start}”.`)
    if (costText && cost === null) return setError('Write the cost as a plain amount, like 120 or 120,50.')
    if (linkText && !link) return setError('The link must be a web address, like hotel.com.')
    setBusy(true)
    setError(null)
    try {
      await onSave({
        ...draft, title: draft.title.trim().slice(0, 200), from: tidy(draft.from)?.slice(0, 200) ?? null, to: tidy(draft.to)?.slice(0, 200) ?? null, bookingRef: tidy(draft.bookingRef),
        startTime: draft.startTime || null, endTime: draft.endTime || null, cost, link, notes: text('notes'),
      }, { add: added, remove: removed })
    } catch (error) {
      setError(whyNotSaved(error, 'This was not saved. Check your connection, then try again.'))
      setBusy(false)
    }
  }

  const files = (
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
            chooseFiles([...(e.target.files ?? [])])
            e.target.value = ''
          }}
        />
      </label>
      <p className="form-note">
        PDF or photo, up to 10 MB each.{(isStay || isFlight) && ' Details found in a PDF are filled in for you. It is read on this device.'}
      </p>
      {refused.length > 0 && <p className="form-error" role="alert">{refused.join(' ')}</p>}
      <div className="found" role="status">
        {reading && <p>Reading {reading}</p>}
        {found && found.tickets.length === 0 && <p>No details found in {found.file}. The file is still added, so fill in the rest yourself.</p>}
        {found && found.tickets.length > 0 && <p>Filled in from {found.file}. Check it against your {isStay ? 'booking' : 'ticket'} before saving.</p>}
      </div>
      {found && found.tickets.length > 1 && (
        <div className="found-flights" role="group" aria-label="Flights in this file">
          <p className="form-note">This file holds {found.tickets.length} flights. Save each as its own ticket.</p>
          {found.tickets.map((ticket, i) => (
            <button
              key={ticket.title}
              type="button"
              className="button quiet"
              aria-pressed={i === found.used}
              onClick={() => {
                // Clear what the other flight filled in, so the two never mix.
                const other = found.tickets[found.used] ?? {}
                const blank = Object.fromEntries(Object.keys(other).map((key) => [key, booking[key as keyof Booking]]))
                fill({ ...blank, ...ticket })
                setFound({ ...found, used: i })
              }}
            >
              {ticket.title}{ticket.from && ticket.to && `, ${ticket.from} to ${ticket.to}`}
            </button>
          ))}
        </div>
      )}
    </div>
  )

  return (
    <form className="fields" onSubmit={submit} noValidate>
      <h2>{heading}</h2>
      {/* First on a new booking, because a PDF can save most of the typing. */}
      {isNew && files}
      {!isStay && (
        <label>
          Kind
          <select value={kind} onChange={(e) => change({ kind: e.target.value as BookingKind })}>
            {Object.entries(KIND_LABELS).filter(([k]) => k !== 'stay').map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
      )}
      {isStay ? (
        <>
          <PlaceField
            label="Hotel or place"
            value={draft.title}
            near={near}
            onType={(title) => change({ title })}
            onChoose={({ name, detail, coords }) => change({ title: name.slice(0, 200), address: detail.slice(0, 300) || null, coords })}
          />
          <p className="form-note" role="status">
            {draft.coords ? `On the map${draft.address ? `: ${draft.address}` : ''}` : 'Choose it from the search, or paste its link from Google Maps, to see it on the map.'}
          </p>
        </>
      ) : (
        <>
          <label>
            Name or number
            <input value={draft.title} maxLength={200} autoComplete="off" onChange={(e) => change({ title: e.target.value })} />
          </label>
          <PlaceField
            key={`from ${isFlight}`} label="From" airports={isFlight} near={near} value={draft.from ?? ''}
            onType={(from) => change({ from, fromCoords: null })}
            onChoose={({ name, coords }) => change({ from: name.slice(0, 200), fromCoords: coords })}
          />
          <PlaceField
            key={`to ${isFlight}`} label="To" airports={isFlight} near={near} value={draft.to ?? ''}
            onType={(to) => change({ to, toCoords: null })}
            onChoose={({ name, coords }) => change({ to: name.slice(0, 200), toCoords: coords })}
          />
          <p className="form-note" role="status">
            {draft.fromCoords && draft.toCoords ? 'The journey is drawn on the map.' : `Choose both ${isFlight ? 'airports' : 'places'} from the lists to draw the journey on the map.`}
          </p>
        </>
      )}
      <fieldset className="field-row">
        <legend>{ends.start}</legend>
        <label>Date<input type="date" value={startDate} onChange={(e) => chooseStart(e.target.value)} /></label>
        <label>Time<TimeInput value={draft.startTime ?? ''} onChange={(startTime) => change({ startTime })} /></label>
      </fieldset>
      <fieldset className="field-row">
        <legend>{ends.end}</legend>
        <label>Date<input type="date" value={endDate} min={startDate} onChange={(e) => change({ endDate: e.target.value })} /></label>
        <label>Time<TimeInput value={draft.endTime ?? ''} onChange={(endTime) => change({ endTime })} /></label>
      </fieldset>
      {!isStay && <p className="form-note">Use the local time at each place, as on the ticket.</p>}
      <div className="field-row">
        <label>
          Booking reference
          <input value={draft.bookingRef ?? ''} maxLength={200} autoComplete="off" onChange={(e) => change({ bookingRef: e.target.value })} />
        </label>
        <label>
          Cost, {currency}
          <input name="cost" inputMode="decimal" defaultValue={booking.cost === null ? '' : moneyInput(booking.cost, currency)} />
        </label>
      </div>
      <label>Link<input name="link" inputMode="url" defaultValue={booking.link ?? ''} maxLength={2000} /></label>
      <label>Notes<textarea name="notes" rows={2} defaultValue={booking.notes ?? ''} maxLength={4000} /></label>
      {!isNew && files}

      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="button quiet" onClick={onCancel}>Cancel</button>
        <button className="button primary" disabled={busy || reading !== null}>{busy ? 'Saving' : isStay ? 'Save stay' : 'Save ticket'}</button>
      </div>
    </form>
  )
}
