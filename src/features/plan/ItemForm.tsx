import { useState, type FormEvent } from 'react'
import { webLink } from '../../lib/links'
import { moneyInput, parseMoney } from '../../lib/money'
import { useOnline } from '../../lib/offline'
import type { Coords, ItemType, PlanItem } from '../../lib/types'
import { addressQuery, atAddress } from '../../services/address'
import { searchPlaces, type Place } from '../../services/places'
import { usePlaceSearch } from '../../services/usePlaceSearch'
import { TimeInput } from '../../ui/TimeInput'
import { AddressField } from './AddressField'
import type { ItemPatch } from './editor'
import { timeOf } from '../../lib/hours'
import { isTooSoon, offeredTime, type Earliest } from './timing'

const TYPES: Record<ItemType, string> = {
  sight: 'Something to see', food: 'Food and drink', stay: 'Place to stay', transport: 'Station or airport', other: 'Something else',
}

type Props = {
  heading: string
  item: PlanItem
  currency: string
  /** The middle of the trip, to find the right one of several streets. */
  near: Coords | null
  /** The soonest you can be there, when the stops before it say so. */
  earliest?: Earliest | undefined
  /** A place to stay goes on to its nights after this. */
  asksNights?: boolean
  onSave: (patch: ItemPatch) => void
  onCancel: () => void
}

export function ItemForm({ heading, item, currency, near, earliest, asksNights = false, onSave, onCancel }: Props) {
  const online = useOnline()
  const [error, setError] = useState<string | null>(null)
  const [type, setType] = useState(item.type)
  const [time, setTime] = useState(item.time ?? '')
  const [address, setAddress] = useState(item.address ?? '')
  const [chosen, setChosen] = useState<Place | null>(null)
  const [busy, setBusy] = useState(false)
  const isTyped = address.trim() !== (item.address ?? '')
  // Without an address, the name may be one, or the name of the place.
  const wanted = chosen ? '' : isTyped ? address : item.coords ? '' : address || item.title
  const query = addressQuery(wanted)
  const search = usePlaceSearch(query, near)
  const matches = search.isCurrent ? atAddress(wanted, search.places ?? [], near) : []
  /** Only an address you wrote puts a stop on the map by itself, and only one that was not there yet. */
  const finds = isTyped && !item.coords && !chosen
  const target = chosen ?? (finds ? matches[0] ?? null : null)
  const isStay = asksNights && type === 'stay'
  const offered = earliest && offeredTime(earliest)

  /** The answer when saving comes before it. */
  async function locate() {
    if (!finds || query.length < 3 || search.isCurrent) return target
    setBusy(true)
    try {
      return atAddress(wanted, await searchPlaces(query, near, AbortSignal.timeout(5000)), near)[0] ?? null
    } catch {
      return null
    } finally {
      setBusy(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    const cost = text('cost') ? parseMoney(text('cost'), currency) : null
    const link = text('link') ? webLink(text('link')) : null
    const minutes = text('minutes') ? Number(text('minutes')) : null
    if (!text('title')) return setError('Give the stop a name.')
    if (minutes !== null && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440)) return setError('Write the visit length in whole minutes, up to 1440.')
    // A time from before is left alone, so a note can still be saved.
    if (earliest && time && time !== item.time && isTooSoon(time, earliest)) return setError(offered ? `You can be here at ${timeOf(earliest.at)} at the earliest. Choose that or later.` : 'There is no time left for this stop on this day.')
    if (text('cost') && cost === null) return setError('Write the cost as a plain amount, like 12 or 12,50.')
    if (text('link') && !link) return setError('The link must be a web address, like museum.com.')
    const place = await locate()
    onSave({
      title: text('title'),
      type,
      time: time || null,
      visitMinutes: minutes,
      plannedCost: cost,
      link,
      bookingRef: text('bookingRef') || null,
      notes: text('notes') || null,
      ...(isTyped && { address: address.trim() || null }),
      ...(place && { coords: place.coords }),
    })
  }

  return (
    <form className="fields" onSubmit={submit} noValidate>
      <h2>{heading}</h2>
      <label>Name<input name="title" defaultValue={item.title} maxLength={200} autoFocus /></label>
      <label>
        Kind
        <select value={type} onChange={(e) => setType(e.target.value as ItemType)}>
          {Object.entries(TYPES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      {isStay && <p className="form-note" role="status">Next you choose the nights. It then shows as your stay on each of those days, instead of as a stop.</p>}
      <AddressField
        value={address}
        onType={(text) => { setAddress(text); setChosen(null) }}
        isLocated={item.coords !== null}
        target={target}
        // Until an address is written, only places that fit the name are worth showing.
        choices={isTyped && search.isCurrent && matches.length === 0 ? search.places ?? [] : matches}
        onChoose={(place) => {
          setChosen(place)
          setAddress([place.name, place.address].filter(Boolean).join(', ').slice(0, 300))
        }}
        status={!isTyped || !address.trim() || chosen ? 'idle' : search.isError ? 'failed' : query.length < 3 ? 'idle' : search.isCurrent ? 'done' : 'searching'}
      />
      <div className="field-row">
        <label>Time<TimeInput value={time} aria-describedby={earliest && 'earliest-time'} onChange={(next) => { setTime(next); setError(null) }} /></label>
        {!isStay && <label>Visit length, minutes<input name="minutes" inputMode="numeric" defaultValue={item.visitMinutes ?? ''} /></label>}
        <label>
          Cost, {currency}
          <input name="cost" inputMode="decimal" defaultValue={item.plannedCost === null ? '' : moneyInput(item.plannedCost, currency)} />
        </label>
        <label>Booking reference<input name="bookingRef" defaultValue={item.bookingRef ?? ''} maxLength={200} /></label>
      </div>
      {earliest && (
        <p id="earliest-time" className={`form-note${time && isTooSoon(time, earliest) ? ' is-warning' : ''}`}>
          {offered ? earliest.likely ? `About ${offered}: ${earliest.likely.why}. ` : `From ${timeOf(earliest.at)}: ${earliest.why}. ` : `No time left on this day: ${earliest.why}.`}
          {offered && time !== offered && <button type="button" className="link" onClick={() => { setTime(offered); setError(null) }}>Use {offered}</button>}
        </p>
      )}
      <label>Link<input name="link" inputMode="url" defaultValue={item.link ?? ''} maxLength={2000} /></label>
      <label>Notes<textarea name="notes" rows={3} defaultValue={item.notes ?? ''} maxLength={4000} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!online && <p className="form-note is-warning" role="status">You are offline. Keep this open, and save it when you are connected again.</p>}
      <div className="actions">
        <button type="button" className="button quiet" onClick={onCancel}>Cancel</button>
        <button className="button primary" disabled={!online || busy}>{isStay ? 'Choose the nights' : 'Save stop'}</button>
      </div>
    </form>
  )
}
