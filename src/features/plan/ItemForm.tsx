import { useState, type FormEvent } from 'react'
import { moneyInput, parseMoney } from '../../lib/money'
import type { ItemType, PlanItem } from '../../lib/types'
import type { ItemPatch } from './editor'

const TYPES: Record<ItemType, string> = {
  sight: 'Something to see', food: 'Food and drink', stay: 'Place to stay', transport: 'Station or airport', other: 'Something else',
}

type Props = {
  heading: string
  item: PlanItem
  currency: string
  onSave: (patch: ItemPatch) => void
  onCancel: () => void
}

/** Adds https:// when it is missing. Returns null when it is not a web address. */
function webLink(text: string): string | null {
  const url = URL.parse(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`)
  return url && /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? url.href : null
}

export function ItemForm({ heading, item, currency, onSave, onCancel }: Props) {
  const [error, setError] = useState<string | null>(null)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    const cost = text('cost') ? parseMoney(text('cost'), currency) : null
    const link = text('link') ? webLink(text('link')) : null
    const minutes = text('minutes') ? Number(text('minutes')) : null
    if (!text('title')) return setError('Give the stop a name.')
    if (minutes !== null && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440)) return setError('Write the visit length in whole minutes, up to 1440.')
    if (text('cost') && cost === null) return setError('Write the cost as a plain amount, like 12 or 12,50.')
    if (text('link') && !link) return setError('The link must be a web address, like museum.com.')
    onSave({
      title: text('title'),
      type: text('type') as ItemType,
      time: text('time') || null,
      visitMinutes: minutes,
      plannedCost: cost,
      link,
      bookingRef: text('bookingRef') || null,
      notes: text('notes') || null,
    })
  }

  return (
    <form className="fields" onSubmit={submit} noValidate>
      <h2>{heading}</h2>
      <label>Name<input name="title" defaultValue={item.title} maxLength={200} autoFocus /></label>
      <label>
        Kind
        <select name="type" defaultValue={item.type}>
          {Object.entries(TYPES).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
        </select>
      </label>
      <div className="field-row">
        <label>Time<input name="time" type="time" defaultValue={item.time ?? ''} /></label>
        <label>Visit length, minutes<input name="minutes" inputMode="numeric" defaultValue={item.visitMinutes ?? ''} /></label>
        <label>
          Cost, {currency}
          <input name="cost" inputMode="decimal" defaultValue={item.plannedCost === null ? '' : moneyInput(item.plannedCost, currency)} />
        </label>
        <label>Booking reference<input name="bookingRef" defaultValue={item.bookingRef ?? ''} maxLength={200} /></label>
      </div>
      <label>Link<input name="link" inputMode="url" defaultValue={item.link ?? ''} maxLength={2000} /></label>
      <label>Notes<textarea name="notes" rows={3} defaultValue={item.notes ?? ''} maxLength={4000} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="button quiet" onClick={onCancel}>Cancel</button>
        <button className="button primary">Save stop</button>
      </div>
    </form>
  )
}
