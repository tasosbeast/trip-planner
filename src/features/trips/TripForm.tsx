import { useMemo, useState, type FormEvent } from 'react'
import { daysBetween, today } from '../../lib/dates'
import { moneyInput, parseMoney } from '../../lib/money'
import type { TripSummary } from '../../lib/types'
import { whyNotSaved } from '../../lib/whyNotSaved'
import type { TripInput } from './api'

type Props = {
  trip?: TripSummary
  /** The day of each planned stop, to say what a change of dates does to them. */
  stopDays?: number[]
  hasBookings?: boolean
  onSave: (input: TripInput) => Promise<unknown>
  onCancel: () => void
}

export function TripForm({ trip, stopDays = [], hasBookings = false, onSave, onCancel }: Props) {
  const [name, setName] = useState(trip?.name ?? '')
  const [startDate, setStartDate] = useState(trip?.startDate ?? '')
  const [endDate, setEndDate] = useState(trip?.endDate ?? '')
  const [currency, setCurrency] = useState(trip?.currency ?? 'EUR')
  const [budget, setBudget] = useState(
    trip && trip.budget !== null ? moneyInput(trip.budget, trip.currency) : '',
  )
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const currencies = useMemo(() => {
    const names = new Intl.DisplayNames('en', { type: 'currency' })
    return Intl.supportedValuesOf('currency').map((code) => ({ code, name: names.of(code) ?? code }))
  }, [])

  const lastDay = startDate && endDate && endDate >= startDate ? daysBetween(startDate, endDate) : null
  const cutOff = lastDay === null ? 0 : stopDays.filter((day) => day > lastDay).length
  const moves = !!trip && !!startDate && startDate !== trip.startDate && stopDays.length > 0

  async function submit(event: FormEvent) {
    event.preventDefault()
    const amount = budget.trim() ? parseMoney(budget, currency) : null
    if (!name.trim()) return setError('Give the trip a name.')
    if (!startDate || !endDate) return setError('Choose the first and last day.')
    if (endDate < startDate) return setError('The last day is before the first day.')
    if (daysBetween(startDate, endDate) > 365) return setError('A trip can last up to 366 days.')
    if (budget.trim() && amount === null) return setError('Write the budget as a plain amount, like 1200 or 1200,50.')
    setBusy(true)
    setError(null)
    try {
      await onSave({ name: name.trim(), startDate, endDate, currency, budget: amount })
    } catch (error) {
      setError(whyNotSaved(error, 'The trip was not saved. Check your connection, then try again.'))
      setBusy(false)
    }
  }

  return (
    <form className="fields" onSubmit={submit} noValidate>
      <h2>{trip ? 'Edit trip' : 'New trip'}</h2>
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus />
      </label>
      <div className="field-row">
        <label>
          First day
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value)
              if (!endDate) setEndDate(e.target.value)
            }}
          />
        </label>
        <label>
          Last day
          <input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} />
        </label>
      </div>
      {endDate >= startDate && startDate > '2000' && endDate < today() && (
        <p className="form-note is-warning" role="status">These dates are in the past. Check the year.</p>
      )}
      {moves && <p className="form-note">The plan moves with the first day: day 1 stays day 1.</p>}
      {hasBookings && trip && (startDate !== trip.startDate || endDate !== trip.endDate) && (
        <p className="form-note">Stays and tickets keep their own dates.</p>
      )}
      {cutOff > 0 && (
        <p className="form-note" role="status">
          {cutOff === 1 ? '1 stop is' : `${cutOff} stops are`} on days you are removing. {cutOff === 1 ? 'It moves' : 'They move'} to Ideas.
        </p>
      )}
      <div className="field-row">
        <label>
          Budget (optional)
          <input inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} />
        </label>
        <label>
          Currency
          <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {currencies.map(({ code, name }) => (
              <option key={code} value={code}>{code}, {name}</option>
            ))}
          </select>
        </label>
      </div>
      {trip && currency !== trip.currency && (
        <p className="form-note is-warning" role="status">Amounts already entered are not converted.</p>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="button quiet" onClick={onCancel}>Cancel</button>
        <button className="button primary" disabled={busy}>{trip ? 'Save changes' : 'Create trip'}</button>
      </div>
    </form>
  )
}
