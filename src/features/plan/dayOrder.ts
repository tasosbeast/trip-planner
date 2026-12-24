/** Smaller gains than this are not worth changing a plan for. */
const WORTH_IT = 0.5
/** Tries fewer starting points on very long trips, to stay quick. */
const starts = (days: number) => (days > 40 ? 1 : days > 25 ? 2 : 6)

type Search<Block> = {
  /** The stops of each day, by day. */
  first: Block[]
  isEmpty: (block: Block) => boolean
  /** The same stops the other way around. */
  turn: (block: Block) => Block
  gap: (from: Block, to: Block) => number
  cost: (order: Block[]) => number
}

/** Moves whole days around for as long as that makes the trip better. */
function settle<Block>(first: Block[], { cost, turn, isEmpty }: Search<Block>): { order: Block[]; cost: number } {
  let order = first
  let lowest = cost(order)
  const take = (next: Block[]) => {
    const value = cost(next)
    if (value >= lowest - WORTH_IT) return false
    order = next
    lowest = value
    return true
  }
  for (let pass = 0; pass < 20; pass++) {
    let better = false
    for (let from = 0; from < order.length; from++) {
      if (!isEmpty(order[from]!)) better = take(order.with(from, turn(order[from]!))) || better
      for (let to = from + 1; to < order.length; to++) {
        const stretch = order.slice(from, to + 1)
        if (stretch.every(isEmpty)) continue
        better = take(order.toSpliced(from, stretch.length, ...stretch.toReversed().map(turn))) || better
        better = take(order.with(from, order[to]!).with(to, order[from]!)) || better
      }
      for (let size = 1; size <= 3 && from + size <= order.length; size++) {
        for (let to = 0; to <= order.length - size; to++) {
          const moving = order.slice(from, from + size)
          if (to === from || moving.every(isEmpty)) continue
          const others = order.toSpliced(from, size)
          better = take(others.toSpliced(to, 0, ...moving)) || better
          better = take(others.toSpliced(to, 0, ...moving.toReversed().map(turn))) || better
        }
      }
    }
    if (!better) break
  }
  return { order, cost: lowest }
}

/** Puts days in the order that makes one route of the trip. The first order wins unless another is better. */
export function orderDays<Block>(search: Search<Block>): Block[] {
  const { first, isEmpty, gap } = search
  const places = first.flatMap((block, at) => (isEmpty(block) ? [] : [at]))
  if (places.length === 0) return first
  // Settling a jumbled order is the slow part, so a very long trip only settles the route found below.
  let best = places.length > 40 ? { order: first, cost: search.cost(first) } : settle(first, search)
  // A search that only takes small steps can get stuck, so it also starts from "always go to the closest next".
  for (const start of places.slice(0, starts(places.length))) {
    const left = places.map((at) => first[at]!).filter((block) => block !== first[start])
    const route = [first[start]!]
    while (left.length > 0) {
      const here = route.at(-1)!
      const next = left.reduce((a, b) => (gap(here, b) < gap(here, a) ? b : a))
      left.splice(left.indexOf(next), 1)
      route.push(next)
    }
    const order = [...first]
    places.forEach((at, i) => { order[at] = route[i]! })
    const found = settle(order, search)
    if (found.cost < best.cost - WORTH_IT) best = found
  }
  return best.order
}
