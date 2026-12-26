export type Share = { userId: string; amount: number }
export type Expense = {
  id: string
  title: string
  category: Category
  /** Integer minor units of the trip currency. */
  amount: number
  /** YYYY-MM-DD */
  date: string
  paidBy: string
  shares: Share[]
  /** The planned stop or booking this pays for. */
  itemId: string | null
  bookingId: string | null
  /** Nothing more is to be paid for that stop or booking. A deposit leaves the rest planned. */
  settles: boolean
}
export type Payment = { id: string; from: string; to: string; amount: number; date: string }

export const CATEGORIES = {
  stay: 'Places to stay', transport: 'Transport', food: 'Food', sight: 'Sights', shopping: 'Shopping', other: 'Other',
} as const
export type Category = keyof typeof CATEGORIES

/** Shares that add up exactly. Odd cents go to the first people in a fixed order. */
export function splitEqually(amount: number, people: string[]): Share[] {
  if (people.length === 0) return []
  const each = Math.floor(amount / people.length)
  const extra = amount - each * people.length
  return people.toSorted().map((userId, i) => ({ userId, amount: each + (i < extra ? 1 : 0) }))
}

/** What each person is owed (above zero) or owes (below zero). Always adds up to zero. */
export function balances(expenses: Expense[], payments: Payment[]): Map<string, number> {
  const net = new Map<string, number>()
  const add = (id: string, amount: number) => net.set(id, (net.get(id) ?? 0) + amount)
  for (const e of expenses) {
    add(e.paidBy, e.amount)
    for (const s of e.shares) add(s.userId, -s.amount)
  }
  for (const p of payments) {
    add(p.from, p.amount)
    add(p.to, -p.amount)
  }
  return net
}

/** Few payments that settle everything: never more than one fewer than the people involved. */
export function settleUp(net: Map<string, number>): Omit<Payment, 'id' | 'date'>[] {
  const open = [...net].filter(([, amount]) => amount !== 0).map(([id, amount]) => ({ id, amount }))
  const payments: Omit<Payment, 'id' | 'date'>[] = []
  const pay = (from: (typeof open)[number], to: (typeof open)[number]) => {
    const amount = Math.min(-from.amount, to.amount)
    from.amount += amount
    to.amount -= amount
    payments.push({ from: from.id, to: to.id, amount })
  }
  // People whose amounts match exactly need only one payment between them.
  for (const debtor of open) {
    const match = debtor.amount < 0 && open.find((o) => o.amount === -debtor.amount)
    if (match) pay(debtor, match)
  }
  for (;;) {
    const [from] = open.filter((o) => o.amount < 0).sort((a, b) => a.amount - b.amount || a.id.localeCompare(b.id))
    const [to] = open.filter((o) => o.amount > 0).sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id))
    if (!from || !to) return payments
    pay(from, to)
  }
}
