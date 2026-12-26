import { useState, type FormEvent } from 'react'
import { formatMoney, moneyInput, parseMoney } from '../../lib/money'
import { whyNotSaved } from '../../lib/whyNotSaved'
import type { Member } from '../people/api'
import type { Planned } from './overview'
import { CATEGORIES, splitEqually, type Category, type Expense, type Share } from './settleUp'

type Props = {
  expense: Expense
  isNew: boolean
  /** The planned cost it pays for, and what is still to be paid of it without this expense. */
  planned?: Planned | undefined
  currency: string
  /** People who can take part: those on the trip, and anyone already in this expense. */
  people: Member[]
  onSave: (expense: Expense) => Promise<void>
  onDelete: () => Promise<void>
  onCancel: () => void
}

const isEqual = ({ amount, shares }: Expense) => {
  const equal = new Map(splitEqually(amount, shares.map((s) => s.userId)).map((s) => [s.userId, s.amount]))
  return shares.every((s) => equal.get(s.userId) === s.amount)
}

export function ExpenseForm({ expense, isNew, planned, currency, people, onSave, onDelete, onCancel }: Props) {
  const [amountText, setAmountText] = useState(expense.amount ? moneyInput(expense.amount, currency) : '')
  const [equal, setEqual] = useState(() => isEqual(expense))
  const [included, setIncluded] = useState(() => new Set(expense.shares.map((s) => s.userId)))
  const [custom, setCustom] = useState<Record<string, string>>(
    () => Object.fromEntries(expense.shares.map((s) => [s.userId, s.amount ? moneyInput(s.amount, currency) : ''])),
  )
  /** null follows the amount: less than what is left is probably a deposit. */
  const [chosenFull, setChosenFull] = useState<boolean | null>(isNew ? null : expense.settles)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const amount = parseMoney(amountText, currency)
  const toPay = planned?.amount ?? 0
  const full = chosenFull ?? (amount === null || amount >= toPay)
  const rest = toPay - (amount ?? 0)
  const equalShares = new Map(splitEqually(amount ?? 0, [...included]).map((s) => [s.userId, s.amount]))
  const typed = people.map(({ id }) => ({ userId: id, amount: custom[id]?.trim() ? parseMoney(custom[id], currency) : 0 }))
  const unread = typed.some((s) => s.amount === null)
  const unshared = (amount ?? 0) - typed.reduce((sum, s) => sum + (s.amount ?? 0), 0)

  function chooseCustom() {
    // Starts from the equal shares, so only the differences need typing.
    setCustom(Object.fromEntries([...equalShares].map(([id, share]) => [id, share ? moneyInput(share, currency) : ''])))
    setEqual(false)
  }

  async function run(action: () => Promise<void>, message: string) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (error) {
      setError(whyNotSaved(error, message))
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    if (!text('title')) return setError('Say what it was for.')
    if (amount === null) return setError('Write the amount like 12.50.')
    if (amount === 0 || amount > 1e12) return setError('The amount must be more than zero.')
    if (!text('date')) return setError('Choose the date.')
    let shares: Share[]
    if (equal) {
      if (included.size === 0) return setError('Choose who it was for.')
      shares = splitEqually(amount, [...included])
    } else {
      if (unread) return setError('Write each share like 12.50.')
      if (unshared !== 0) return setError('The shares must add up to the amount.')
      shares = typed.map((s) => ({ userId: s.userId, amount: s.amount ?? 0 }))
    }
    void run(() => onSave({
      ...expense, title: text('title'), category: text('category') as Category, amount, date: text('date'),
      paidBy: text('paidBy') || expense.paidBy, shares: shares.filter((s) => s.amount > 0),
      settles: planned && toPay > 0 ? full : expense.settles,
    }), 'It was not saved. Check your connection, then try again.')
  }

  return (
    <form className="fields" onSubmit={submit} noValidate>
      <h2>{isNew ? 'Add an expense' : 'Edit expense'}</h2>
      <label>
        What was it for
        <input name="title" defaultValue={expense.title} maxLength={200} autoFocus />
      </label>
      <div className="field-row">
        <label>
          Amount ({currency})
          <input inputMode="decimal" value={amountText} onChange={(e) => setAmountText(e.target.value)} />
        </label>
        <label>
          Date
          <input name="date" type="date" defaultValue={expense.date} />
        </label>
      </div>
      {planned && toPay > 0 && (
        <fieldset>
          <legend>This is a</legend>
          <div className="split-mode">
            <button type="button" className="button quiet" aria-pressed={!full} onClick={() => setChosenFull(false)}>Partial payment</button>
            <button type="button" className="button quiet" aria-pressed={full} onClick={() => setChosenFull(true)}>Full payment</button>
          </div>
          <p className="form-note" role="status">
            {full
              ? `Nothing more is planned for this${amount !== null && amount !== toPay ? `, although ${formatMoney(toPay, currency)} was still to be paid` : ''}.`
              : rest > 0 ? `${formatMoney(rest, currency)} of ${formatMoney(planned.cost, currency)} stays planned.` : 'That is all there was to pay.'}
          </p>
        </fieldset>
      )}
      <label>
        Kind
        <select name="category" defaultValue={expense.category}>
          {Object.entries(CATEGORIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {people.length > 1 && (
        <>
          <label>
            Paid by
            <select name="paidBy" defaultValue={expense.paidBy}>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <fieldset>
            <legend>Split</legend>
            <div className="split-mode">
              <button type="button" className="button quiet" aria-pressed={equal} onClick={() => { setEqual(true) }}>Equally</button>
              <button type="button" className="button quiet" aria-pressed={!equal} onClick={() => { if (equal) chooseCustom() }}>By amount</button>
            </div>
            <ul className="split">
              {people.map((p) => (
                <li key={p.id}>
                  {equal ? (
                    <>
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={included.has(p.id)}
                          onChange={(e) => {
                            const next = new Set(included)
                            if (e.target.checked) next.add(p.id)
                            else next.delete(p.id)
                            setIncluded(next)
                          }}
                        />
                        {p.name}
                      </label>
                      <span>{included.has(p.id) && amount ? formatMoney(equalShares.get(p.id) ?? 0, currency) : ''}</span>
                    </>
                  ) : (
                    <label className="share">
                      {p.name}
                      <input
                        inputMode="decimal"
                        aria-label={`Share of ${p.name}`}
                        value={custom[p.id] ?? ''}
                        placeholder="0"
                        onChange={(e) => setCustom({ ...custom, [p.id]: e.target.value })}
                      />
                    </label>
                  )}
                </li>
              ))}
            </ul>
            {!equal && !unread && amount !== null && unshared !== 0 && (
              <p className="form-note is-warning" role="status">
                {unshared > 0 ? `${formatMoney(unshared, currency)} left to share` : `${formatMoney(-unshared, currency)} too much`}
              </p>
            )}
          </fieldset>
        </>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="actions">
        {!isNew && (
          <button type="button" className="button quiet" disabled={busy} onClick={() => void run(onDelete, 'It was not deleted. Check your connection, then try again.')}>
            Delete
          </button>
        )}
        <button type="button" className="button quiet" onClick={onCancel}>Cancel</button>
        <button className="button primary" disabled={busy}>Save expense</button>
      </div>
    </form>
  )
}
