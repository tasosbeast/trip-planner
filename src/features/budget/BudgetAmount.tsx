import { useState, type FormEvent } from 'react'
import { moneyInput, parseMoney } from '../../lib/money'

type Props = { budget: number | null; currency: string; onSave: (budget: number | null) => Promise<void> }

/** Sets the budget where it is used. */
export function BudgetAmount({ budget, currency, onSave }: Props) {
  const [text, setText] = useState(budget === null ? '' : moneyInput(budget, currency))
  const [isOpen, setIsOpen] = useState(budget === null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!isOpen) return <button type="button" className="link budget-change" onClick={() => setIsOpen(true)}>Change the budget</button>

  async function submit(event: FormEvent) {
    event.preventDefault()
    const amount = text.trim() ? parseMoney(text, currency) : null
    if (text.trim() ? amount === null : budget === null) return setError('Write the budget as a plain amount, like 1200.')
    if (amount === budget) return setIsOpen(false)
    setError(null)
    setBusy(true)
    try {
      await onSave(amount)
    } catch {
      setError('The budget was not saved. Check your connection, then try again.')
      setBusy(false)
    }
  }

  return (
    <form className="budget-set" onSubmit={(e) => void submit(e)} noValidate>
      <label htmlFor="budget-amount">{budget === null ? 'Set a budget to see what is left' : 'Budget for the whole trip'}, {currency}</label>
      <div>
        <input id="budget-amount" inputMode="decimal" autoComplete="off" value={text} autoFocus={budget !== null} onChange={(e) => { setText(e.target.value); setError(null) }} />
        <button className="button primary" disabled={busy}>Save</button>
        {budget !== null && <button type="button" className="button quiet" onClick={() => { setText(moneyInput(budget, currency)); setError(null); setIsOpen(false) }}>Cancel</button>}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  )
}
