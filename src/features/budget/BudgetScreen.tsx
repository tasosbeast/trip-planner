import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type CSSProperties } from 'react'
import { Link, useParams } from 'react-router'
import { dayColor } from '../../lib/dayColors'
import { daysBetween, formatDay, today } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { useOnline } from '../../lib/offline'
import { Dialog } from '../../ui/Dialog'
import { Toast } from '../../ui/Toast'
import { Waiting } from '../../ui/Waiting'
import { useUser } from '../auth/session'
import { listMembers } from '../people/api'
import { getTrip, setBudget } from '../trips/api'
import { listBookings } from '../trips/bookingsApi'
import { listItems } from '../trips/itemsApi'
import { dayNow } from '../today/steps'
import { TripBar } from '../trips/TripBar'
import { useLiveTrip } from '../trips/useLiveTrip'
import { deleteExpense, deletePayment, loadMoney, saveExpense, savePayment } from './api'
import { BudgetAmount } from './BudgetAmount'
import { ExpenseForm } from './ExpenseForm'
import { overview, plannedCosts, type Line, type Planned } from './overview'
import { PaymentForm } from './PaymentForm'
import { balances, CATEGORIES, settleUp, splitEqually, type Category, type Expense, type Payment } from './settleUp'

const shortDay = (date: string) => formatDay(date, { weekday: 'short', day: 'numeric', month: 'short' })

export function BudgetScreen() {
  const { tripId = '' } = useParams()
  const user = useUser()
  const queryClient = useQueryClient()
  const online = useOnline()
  const key = (kind: string) => [kind, user.id, tripId]
  const summary = useQuery({ queryKey: key('trip'), queryFn: () => getTrip(tripId) })
  const enabled = !!summary.data
  const items = useQuery({ queryKey: key('items'), queryFn: () => listItems(tripId), enabled })
  const bookings = useQuery({ queryKey: key('bookings'), queryFn: () => listBookings(tripId), enabled })
  const members = useQuery({ queryKey: key('members'), queryFn: () => listMembers(tripId), enabled })
  const money = useQuery({ queryKey: key('money'), queryFn: () => loadMoney(tripId), enabled })
  useLiveTrip(tripId, user.id, enabled && online)
  const [editing, setEditing] = useState<{ expense: Expense; isNew: boolean } | null>(null)
  const [paying, setPaying] = useState<Payment | null>(null)
  const [deleted, setDeleted] = useState<{ text: string; undo: () => Promise<void> } | null>(null)
  const [failed, setFailed] = useState(false)

  if (summary.data === null) {
    return <p className="page-message">This trip does not exist, or you are not on it. <Link to="/">Go to your trips</Link></p>
  }
  if (!summary.data || !items.data || !bookings.data || !members.data || !money.data) {
    const broken = [summary, items, bookings, members, money].some((q) => q.isError)
    return broken ? (
      <p className="page-message" role="alert">
        The budget could not load.{' '}
        <button type="button" className="link" onClick={() => void queryClient.refetchQueries({ predicate: ({ state }) => state.status === 'error' })}>Try again</button>
      </p>
    ) : <Waiting>Opening the budget</Waiting>
  }

  const trip = { ...summary.data, items: items.data, bookings: bookings.data }
  const { payments } = money.data
  // What an earlier version kept on this device does not say, and was in full.
  const expenses = money.data.expenses.map((e) => ({ ...e, settles: (e.settles as boolean | undefined) ?? true }))
  const show = (amount: number) => formatMoney(amount, trip.currency)
  const { spent, planned, open, byCategory, byDay } = overview(trip, expenses)
  const current = members.data.filter((m) => !m.left)
  const name = (id: string) => (id === user.id ? 'You' : members.data.find((m) => m.id === id)?.name ?? 'Someone')
  const net = balances(expenses, payments)
  const debts = settleUp(net)
  const shared = current.length > 1 || net.size > 1
  const mine = net.get(user.id) ?? 0
  const now = today()
  const defaultDate = now > trip.endDate ? trip.endDate : now

  const reload = () => queryClient.invalidateQueries({ queryKey: key('money') })
  const change = async (action: () => Promise<void>) => {
    await action()
    await reload()
  }
  const attempt = async (action: () => Promise<void>) => {
    setFailed(false)
    try {
      await change(action)
      return true
    } catch {
      setFailed(true)
      return false
    }
  }
  function add(plan?: Planned) {
    const amount = plan?.amount ?? 0
    setEditing({
      isNew: true,
      expense: {
        id: crypto.randomUUID(), title: plan?.title ?? '', category: plan?.category ?? 'food', amount, date: defaultDate, paidBy: user.id,
        shares: splitEqually(amount, current.map((m) => m.id)), itemId: plan?.itemId ?? null, bookingId: plan?.bookingId ?? null, settles: true,
      },
    })
  }
  const involved = editing && new Set([editing.expense.paidBy, ...editing.expense.shares.map((s) => s.userId)])
  /** What the open expense pays for, as it stands without it. */
  const paysFor = editing && plannedCosts(trip, expenses.filter((e) => e.id !== editing.expense.id))
    .find((p) => p.key === (editing.expense.bookingId ?? editing.expense.itemId))
  const isPart = (e: Expense) => !e.settles && (e.bookingId ?? e.itemId) !== null
  const left = trip.budget === null ? null : trip.budget - spent - planned

  return (
    <main className="budget">
      <TripBar current="budget" tripId={trip.id} day={dayNow(trip, new Date())?.day} />
      <header className="trips-header">
        <div>
          <h1>Budget</h1>
          <p>{trip.name}</p>
        </div>
        {online && <button type="button" className="button primary" onClick={() => add()}>Add expense</button>}
      </header>

      <section className="budget-total" aria-label="Totals">
        <p className="budget-spent"><strong>{show(spent)}</strong> spent{trip.budget !== null && ` of ${show(trip.budget)}`}</p>
        {trip.budget !== null && trip.budget > 0 && (
          <div className="budget-bar" aria-hidden="true">
            <span style={{ width: `${Math.min(100, (spent / trip.budget) * 100)}%` }} />
            <span className="is-planned" style={{ width: `${Math.max(0, Math.min(100 - (spent / trip.budget) * 100, (planned / trip.budget) * 100))}%` }} />
          </div>
        )}
        {(planned > 0 || left !== null) && <p>
          {planned > 0 && `${show(planned)} more is planned. `}
          {left === null
            ? null
            : left >= 0 ? `${show(left)} is left${planned > 0 ? ' after that' : ''}.` : <span className="is-over">{show(-left)} over budget{planned > 0 && ', with what is planned'}.</span>}
        </p>}
        {online && (
          <BudgetAmount
            key={String(trip.budget)}
            budget={trip.budget}
            currency={trip.currency}
            onSave={async (budget) => {
              queryClient.setQueryData(key('trip'), await setBudget(trip.id, budget))
              void queryClient.invalidateQueries({ queryKey: ['trips'] })
            }}
          />
        )}
      </section>

      <div className="budget-columns">
        <div>
          {shared && (
            <section aria-labelledby="owes">
              <h2 id="owes">Who owes whom</h2>
              {debts.length === 0 ? (
                <p>{expenses.length === 0 ? 'Add what each of you pays, and this shows how to settle up.' : 'You are all settled up.'}</p>
              ) : (
                <>
                  <p>{mine > 0 ? `You get back ${show(mine)}.` : mine < 0 ? `You owe ${show(-mine)}.` : 'You are settled up.'}</p>
                  <ul className="money-rows">
                    {debts.map((d) => (
                      <li key={`${d.from}-${d.to}`}>
                        <span>{name(d.from)} {d.from === user.id ? 'pay' : 'pays'} {d.to === user.id ? 'you' : name(d.to)} <strong>{show(d.amount)}</strong></span>
                        {online && <button type="button" className="button quiet" onClick={() => setPaying({ ...d, id: crypto.randomUUID(), date: now })}>Paid</button>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {payments.length > 0 && (
                <details>
                  <summary>Payments made ({payments.length})</summary>
                  <ul className="money-rows">
                    {payments.map((p) => (
                      <li key={p.id}>
                        <span>{name(p.from)} paid {p.to === user.id ? 'you' : name(p.to)} {show(p.amount)}<small>{shortDay(p.date)}</small></span>
                        {online && <button
                          type="button"
                          className="link"
                          aria-label={`Delete payment of ${show(p.amount)}`}
                          onClick={() => void attempt(() => deletePayment(p.id)).then((ok) => { if (ok) setDeleted({ text: 'Payment deleted', undo: () => savePayment(trip.id, p) }) })}
                        >
                          Delete
                        </button>}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          )}

          <section aria-labelledby="expenses">
            <h2 id="expenses">Expenses</h2>
            {expenses.length === 0 ? <p>Nothing spent yet. What you add here counts against the budget. Costs you write on stops and bookings show up as planned.</p> : (
              <ul className="money-rows">
                {expenses.map((e) => (
                  <li key={e.id}>
                    <button type="button" className="expense" disabled={!online} onClick={() => setEditing({ expense: e, isNew: false })}>
                      <span>
                        {e.title}
                        <small>{shortDay(e.date)}{shared && `, ${e.paidBy === user.id ? 'you' : name(e.paidBy)} paid`}{isPart(e) && ', partial payment'}</small>
                      </span>
                      <strong>{show(e.amount)}</strong>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div>
          {open.length > 0 && (
            <section aria-labelledby="planned">
              <h2 id="planned">Planned, not paid yet</h2>
              <ul className="money-rows">
                {open.map((p) => (
                  <li key={p.key}>
                    <span>{p.title}<small>{shortDay(p.date)}, {show(p.amount)}{p.amount < p.cost && ` left of ${show(p.cost)}`}</small></span>
                    {online && <button type="button" className="button quiet" aria-label={`Record ${p.title} as paid`} onClick={() => add(p)}>Paid</button>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Breakdown title="By kind" lines={byCategory} show={show} label={(k) => CATEGORIES[k as Category]} />
          <Breakdown
            title="By day"
            lines={byDay}
            show={show}
            label={(k) => (k === 'before' ? 'Before the trip' : k === 'after' ? 'After the trip' : shortDay(k))}
            color={(k) => (k === 'before' || k === 'after' ? undefined : dayColor(daysBetween(trip.startDate, k)))}
          />
        </div>
      </div>

      {editing && (
        <Dialog label={editing.isNew ? 'Add an expense' : 'Edit expense'} onClose={() => setEditing(null)}>
          <ExpenseForm
            {...editing}
            expense={editing.isNew && editing.expense.shares.length === 0
              ? { ...editing.expense, shares: current.map((m) => ({ userId: m.id, amount: 0 })) }
              : editing.expense}
            planned={paysFor ?? undefined}
            currency={trip.currency}
            people={members.data.filter((m) => !m.left || involved?.has(m.id))}
            onCancel={() => setEditing(null)}
            onSave={async (e) => { await change(() => saveExpense(trip.id, e)); setEditing(null) }}
            onDelete={async () => {
              const { expense } = editing
              await change(() => deleteExpense(expense.id))
              setEditing(null)
              setDeleted({ text: `Deleted “${expense.title}”`, undo: () => saveExpense(trip.id, expense) })
            }}
          />
        </Dialog>
      )}
      {paying && (
        <Dialog label="Record a payment" onClose={() => setPaying(null)}>
          <PaymentForm
            payment={paying}
            currency={trip.currency}
            people={members.data.filter((m) => !m.left || m.id === paying.from || m.id === paying.to)}
            onCancel={() => setPaying(null)}
            onSave={async (p) => { await change(() => savePayment(trip.id, p)); setPaying(null) }}
          />
        </Dialog>
      )}
      {deleted && (
        <Toast onClose={() => setDeleted(null)}>
          {deleted.text}
          <button type="button" className="link" onClick={() => { void attempt(deleted.undo); setDeleted(null) }}>Undo</button>
        </Toast>
      )}
      {failed && <Toast onClose={() => setFailed(false)}>That change was not saved. Check your connection, then try again.</Toast>}
    </main>
  )
}

type BreakdownProps = {
  title: string
  lines: Line[]
  show: (amount: number) => string
  label: (key: string) => string
  color?: (key: string) => string | undefined
}

function Breakdown({ title, lines, show, label, color }: BreakdownProps) {
  if (lines.length === 0) return null
  const most = Math.max(...lines.map((l) => l.spent + l.planned))
  return (
    <section aria-label={title}>
      <h2>{title}</h2>
      <ul className="breakdown">
        {lines.map(({ key, spent, planned }) => (
          <li key={key} style={{ '--day': color?.(key) } as CSSProperties}>
            <span>{label(key)}</span>
            <span>
              {spent > 0 && <strong>{show(spent)}</strong>}
              {planned > 0 && <small>{show(planned)} planned</small>}
            </span>
            <div className="budget-bar" aria-hidden="true">
              <span style={{ width: `${(spent / most) * 100}%` }} />
              <span className="is-planned" style={{ width: `${(planned / most) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
