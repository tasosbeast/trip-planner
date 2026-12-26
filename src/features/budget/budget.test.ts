import { describe, expect, it } from 'vitest'
import { newBooking } from '../bookings/bookingOps'
import { newItem } from '../plan/planOps'
import { overview } from './overview'
import { balances, settleUp, splitEqually, type Expense } from './settleUp'

const sum = (values: Iterable<number>) => [...values].reduce((a, b) => a + b, 0)
const expense = (paidBy: string, amount: number, people: string[], extra: Partial<Expense> = {}): Expense => ({
  id: crypto.randomUUID(), title: 'x', category: 'food', amount, date: '2027-05-12', paidBy, shares: splitEqually(amount, people), itemId: null, bookingId: null, settles: true, ...extra,
})

describe('splitEqually', () => {
  it('adds up exactly and does not depend on the order of people', () => {
    expect(splitEqually(1000, ['c', 'a', 'b'])).toEqual([{ userId: 'a', amount: 334 }, { userId: 'b', amount: 333 }, { userId: 'c', amount: 333 }])
    for (const amount of [1, 2, 99, 100, 12345]) {
      for (const n of [1, 2, 3, 7]) expect(sum(splitEqually(amount, 'abcdefg'.slice(0, n).split('')).map((s) => s.amount))).toBe(amount)
    }
    expect(splitEqually(100, [])).toEqual([])
  })
})

describe('settling up', () => {
  it('finds who owes whom', () => {
    const net = balances([expense('anna', 9000, ['anna', 'ben', 'eva']), expense('ben', 3000, ['anna', 'ben', 'eva'])], [])
    expect(Object.fromEntries(net)).toEqual({ anna: 5000, ben: -1000, eva: -4000 })
    expect(settleUp(net)).toEqual([{ from: 'eva', to: 'anna', amount: 4000 }, { from: 'ben', to: 'anna', amount: 1000 }])
  })

  it('counts payments already made, in part or too much', () => {
    const spent = [expense('anna', 5000, ['anna', 'ben'])]
    const paid = (amount: number) => settleUp(balances(spent, [{ id: '1', from: 'ben', to: 'anna', amount, date: '2027-05-13' }]))
    expect(paid(1000)).toEqual([{ from: 'ben', to: 'anna', amount: 1500 }])
    expect(paid(2500)).toEqual([])
    expect(paid(3000)).toEqual([{ from: 'anna', to: 'ben', amount: 500 }])
  })

  it('matches equal amounts first', () => {
    expect(settleUp(new Map([['a', -30], ['b', -50], ['c', 50], ['d', 30]]))).toHaveLength(2)
  })

  it('always balances to zero with few payments', () => {
    let seed = 11
    const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n
    const people = ['a', 'b', 'c', 'd', 'e', 'f']
    for (let round = 0; round < 200; round++) {
      const spent = Array.from({ length: 8 }, () => expense(people[random(6)]!, 1 + random(99999), people.slice(0, 1 + random(6))))
      const net = balances(spent, [])
      expect(sum(net.values())).toBe(0)
      const payments = settleUp(net)
      expect(payments.length).toBeLessThan(people.length)
      expect(payments.every((p) => p.amount > 0 && p.from !== p.to)).toBe(true)
      const after = balances(spent, payments.map((p) => ({ ...p, id: '', date: '' })))
      expect([...after.values()].every((v) => v === 0)).toBe(true)
    }
  })
})

describe('overview', () => {
  const stop = { ...newItem({ title: 'Castle', type: 'sight', coords: null }), id: 'stop', dayIndex: 1, plannedCost: 1500 }
  const idea = { ...stop, id: 'idea', dayIndex: null, plannedCost: 9900 }
  const hotel = { ...newBooking('stay', '2027-05-12', '2027-05-14'), id: 'hotel', cost: 20000 }
  const trip = { startDate: '2027-05-12', endDate: '2027-05-14', items: [stop, idea], bookings: [hotel] }

  it('stops counting a planned cost once it is paid, whatever it came to', () => {
    expect(overview(trip, [])).toMatchObject({ spent: 0, planned: 21500 })
    const paid = overview(trip, [expense('a', 18000, ['a'], { bookingId: 'hotel', category: 'stay', date: '2027-03-01' })])
    expect(paid).toMatchObject({ spent: 18000, planned: 1500 })
    expect(paid.byCategory).toEqual([{ key: 'stay', spent: 18000, planned: 0 }, { key: 'sight', spent: 0, planned: 1500 }])
    expect(paid.byDay).toEqual([{ key: 'before', spent: 18000, planned: 0 }, { key: '2027-05-13', spent: 0, planned: 1500 }])
  })
  it('keeps the rest planned after a deposit, until a full payment', () => {
    const deposit = (amount: number) => expense('a', amount, ['a'], { bookingId: 'hotel', category: 'stay', settles: false })
    const only = { ...trip, items: [] }
    expect(overview(only, [deposit(4000)])).toMatchObject({ spent: 4000, planned: 16000, open: [{ cost: 20000, amount: 16000 }] })
    expect(overview(only, [deposit(4000), deposit(5000)])).toMatchObject({ spent: 9000, planned: 11000 })
    // Deposits that cover it all leave nothing, and never less than nothing.
    expect(overview(only, [deposit(15000), deposit(6000)])).toMatchObject({ spent: 21000, planned: 0, open: [] })
    // The final payment came with a discount.
    expect(overview(only, [deposit(4000), { ...deposit(14000), settles: true }])).toMatchObject({ spent: 18000, planned: 0, open: [] })
    expect(overview(only, [deposit(4000)]).byCategory).toEqual([{ key: 'stay', spent: 4000, planned: 16000 }])
  })
})
