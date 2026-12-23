import type { Meal, PlanItem } from '../../lib/types'
import type { Arrangement } from './planOps'

export type ItemPatch = Partial<Omit<PlanItem, 'id' | 'dayIndex' | 'position'>>

/** What the Plan screen can change. Without one, the screen is read-only. */
export type PlanEditor = {
  add: (item: PlanItem) => void
  update: (id: string, patch: ItemPatch) => void
  remove: (id: string) => void
  move: (id: string, toDay: number | null, beforeId: string | null) => void
  /** Places many stops in one go: all of it is saved, or none. */
  arrange: (places: Arrangement[]) => void
  skipMeal: (day: number, meal: Meal, skipped: boolean) => void
}
