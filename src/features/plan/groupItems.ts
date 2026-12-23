import type { PlanItem } from '../../lib/types'

/** Items for one day (or Ideas, when null) in the order they are visited. */
export function itemsForDay(items: PlanItem[], dayIndex: number | null): PlanItem[] {
  return items.filter((i) => i.dayIndex === dayIndex).sort((a, b) => a.position - b.position)
}
