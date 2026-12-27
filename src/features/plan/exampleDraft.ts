import type { Trip } from '../../lib/types'

/** Goes up when what is kept changes shape, so an older draft is left alone. */
const KEY = 'example-1'
type Draft = Pick<Trip, 'startDate' | 'endDate' | 'items' | 'bookings' | 'skippedMeals'>

/** What you changed in the example, as long as this browser tab is open. */
export function readDraft(): Draft | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<Draft> | null
    const { startDate, endDate, items, bookings, skippedMeals } = kept ?? {}
    if (!startDate || !endDate || !Array.isArray(items) || !Array.isArray(bookings) || !Array.isArray(skippedMeals)) return null
    return { startDate, endDate, items, bookings, skippedMeals }
  } catch {
    return null
  }
}

export function keepDraft({ startDate, endDate, items, bookings, skippedMeals }: Draft) {
  // The address of an added file only works until the page reloads.
  const withoutFiles = bookings.map((b) => ({ ...b, files: [] }))
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ startDate, endDate, items, bookings: withoutFiles, skippedMeals }))
  } catch { /* No storage, so it lasts until the page reloads. */ }
}

export function forgetDraft() {
  try { sessionStorage.removeItem(KEY) } catch { /* No storage, so nothing to forget. */ }
}
