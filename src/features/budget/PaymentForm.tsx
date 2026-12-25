import { useState, type FormEvent } from 'react'
import { moneyInput, parseMoney } from '../../lib/money'
import { whyNotSaved } from '../../lib/whyNotSaved'
import type { Member } from '../people/api'
import type { Payment } from './settleUp'

type Props = { payment: Payment; currency: string; people: Member[]; onSave: (payment: Payment) => Promise<void>; onCancel: () => void }

export function PaymentForm({ payment, currency, people, onSave, onCancel }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    const amount = parseMoney(text('amount'), currency)
    if (text('from') === text('to')) return setError('Choose two different people.')
    if (!amount || amount > 1e12) return setError('Write the amount like 12.50.')
    if (!text('date')) return setError('Choose the date.')
    setBusy(true)
    setError(null)
    try {
      await onSave({ ...payment, from: text('from'), to: text('to'), amount, date: text('date') })
    } catch (error) {
      setError(whyNotSaved(error, 'It was not saved. Check your connection, then try again.'))
      setBusy(false)
    }
  }

  const options = people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)
  return (
    <form className="fields" onSubmit={submit} noValidate>
      <div>
        <h2>Record a payment</h2>
        <p className="form-note">For money already given, in cash or by bank. The app does not move any money.</p>
      </div>
      <div className="field-row">
        <label>From<select name="from" defaultValue={payment.from}>{options}</select></label>
        <label>To<select name="to" defaultValue={payment.to}>{options}</select></label>
      </div>
      <div className="field-row">
        <label>
          Amount ({currency})
          <input name="amount" inputMode="decimal" defaultValue={moneyInput(payment.amount, currency)} autoFocus />
        </label>
        <label>Date<input name="date" type="date" defaultValue={payment.date} /></label>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="button quiet" onClick={onCancel}>Cancel</button>
        <button className="button primary" disabled={busy}>Save payment</button>
      </div>
    </form>
  )
}
