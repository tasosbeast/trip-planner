import { plain } from '../../lib/airports'
import { distanceKm } from '../../lib/geo'
import type { Coords, PlanItem } from '../../lib/types'

/** With the same name, two spots of one place can be this far apart, as in a park. */
const SAME_NAME_KM = 0.3
/** With only part of the name the same, as in Belém Tower and Torre de Belém. */
const LIKE_NAME_KM = 0.06
const SMALL_WORDS = new Set(['the', 'of', 'and', 'de', 'da', 'do', 'des', 'del', 'di', 'la', 'le', 'el', 'a', 'an', 'at', 'in'])

const words = (name: string) => {
  const all = plain(name).match(/[\p{L}\p{N}]+/gu) ?? []
  const main = all.filter((w) => !SMALL_WORDS.has(w))
  return new Set(main.length > 0 ? main : all)
}

/** Whether two names on the map stand for one place. */
export function isSamePlace(a: { name: string; coords: Coords }, b: { name: string; coords: Coords }): boolean {
  const km = distanceKm(a.coords, b.coords)
  if (km > SAME_NAME_KM) return false
  const [one, two] = [words(a.name), words(b.name)]
  const shared = [...one].filter((w) => two.has(w)).length
  if (shared === 0) return false
  return (shared === one.size && shared === two.size) || km <= LIKE_NAME_KM
}

const list = (parts: string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`)

/** Says where in the trip a place already is, or null. A stop with another name is named, so you can judge for yourself. */
export function alreadyText(place: { name: string; coords: Coords }, items: PlanItem[], days: string[]): string | null {
  const found = items.filter((i) => i.coords && isSamePlace(place, { name: i.title, coords: i.coords }))
  if (found.length === 0) return null
  const onDays = [...new Set(found.flatMap((i) => i.dayIndex ?? []))].sort((a, b) => a - b).flatMap((day) => days[day] ?? [])
  const where = [
    ...(onDays.length > 2 ? [`on ${onDays.length} days`] : onDays.length > 0 ? [`on ${list(onDays)}`] : []),
    ...(found.some((i) => i.dayIndex === null) ? ['in Ideas'] : []),
  ]
  if (where.length === 0) return null
  const other = [...new Set(found.map((i) => i.title))].filter((title) => plain(title) !== plain(place.name))
  return `Already ${list(where)}${other.length === 1 && found.length === 1 ? `, as ${other[0]}` : ''}`
}
