import { distanceKm } from '../lib/geo'
import type { Coords } from '../lib/types'
import type { Place } from './places'

/** Close enough to the trip that the city does not have to be written. */
const NEAR_KM = 100
/** Words that say nothing about which street it is, and are often written in another way. */
const COMMON = new Set(['road', 'street', 'avenue', 'lane', 'square', 'the', 'rue', 'via', 'calle', 'rua', 'thanon', 'οδος', 'λεωφορος', 'πλατεια'])

export const words = (text: string) =>
  (text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ').match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => !COMMON.has(w.replace(/σ$/, 'ς')) && !COMMON.has(w))

/** Drops what confuses the search: postcodes, and "off some other road". */
export function addressQuery(text: string): string {
  return text
    .replace(/(^|,)\s*(off|near|opposite|behind|next to)\s[^,]*(?=,)/gi, '$1')
    .replace(/(?<![\p{L}\p{N}])(\d{5}|\d{3} \d{2})(?![\p{L}\p{N}])/gu, '')
    .replace(/\s+/g, ' ').replace(/(\s*,)+\s*/g, ', ').replace(/^[\s,]+|[\s,.]+$/g, '')
}

/** The places that really are at an address, the street itself first. A search always answers something. */
export function atAddress(typed: string, places: Place[], near: Coords | null): Place[] {
  const written = new Set(words(typed))
  const isWritten = (part: string) => {
    // A number alone, like a station called "4", is no match.
    const names = words(part).filter((w) => !/^\d+$/.test(w))
    return names.length > 0 && names.every((w) => written.has(w))
  }
  const fits = ({ name, address, coords }: Place) => {
    const [first = '', ...area] = [name, ...address.split(', ')]
    const place = isWritten(first) ? 2 : isWritten(area[0] ?? '') && area.length > 2 ? 1 : 0
    const inArea = area.slice(place === 1 ? 1 : 0).some(isWritten) || (near !== null && distanceKm(near, coords) <= NEAR_KM)
    return inArea ? place : 0
  }
  return places.filter((p) => fits(p) > 0).sort((a, b) => fits(b) - fits(a))
}
