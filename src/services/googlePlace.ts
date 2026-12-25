import { distanceKm } from '../lib/geo'
import { PIN, readGoogleLink, type GooglePlace } from '../lib/googleLink'
import type { Coords, ItemType } from '../lib/types'
import { addressQuery, atAddress, words } from './address'
import { searchPlaces, type Place } from './places'

export type LinkedPlace = {
  key: string
  name: string
  address: string
  coords: Coords
  type: ItemType
  /** Its number in OpenStreetMap, when it is the same place there. */
  osmId: string | null
  /** What tells it apart from the other choices, or how sure its position is. */
  where: string
}
export type GoogleAnswer = { kind: 'place'; name: string; address: string; places: LinkedPlace[]; /** The place search did not answer, so nothing is known about where it is. */ isUnsearched?: boolean } | { kind: 'directions' } | { kind: 'unknown' }

/** The same place on both maps, when Google says exactly where it is. */
const SAME_KM = 0.3
/** Google's area for a place can be a few kilometres off. */
const AREA_KM = 10
/** Without an area, anywhere around the trip. */
const TRIP_KM = 100

/** How long to wait for the kind of a place whose position is known. */
const KIND_MS = 5000
/** How long to wait for its position. */
const POSITION_MS = 10_000

/** One name may say more than the other: "Restaurant Betawi" and "Betawi". */
function isSameName(a: string, b: string) {
  const [short = [], long = []] = [words(a), words(b)].sort((x, y) => x.length - y.length)
  return short.some((w) => w.length > 1 && !/^\d+$/.test(w)) && short.every((w) => long.includes(w))
}

/** What Google adds to a name to say what it is, and the map often leaves out. */
const KIND_WORDS = /(?<!\p{L})(restaurant|ristorante|restaurante|cafe|café|coffee|bar|hotel|hostel|bookstore|bookshop|store|shop)(?!\p{L})/giu
const withoutKind = (name: string) => name.replace(KIND_WORDS, '').replace(/\s+/g, ' ').trim()

async function openShort(path: string, signal: AbortSignal): Promise<string | null> {
  const response = await fetch(`/api/map-link?${new URLSearchParams({ path }).toString()}`, { signal })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Opening the link failed: ${response.status}`)
  return ((await response.json()) as { url: string }).url
}

async function findPlace({ name, address, at, around }: GooglePlace, near: Coords | null, signal: AbortSignal): Promise<LinkedPlace[]> {
  const centre = around ?? near
  const limit = at ? SAME_KM : around ? AREA_KM : TRIP_KM
  const inReach = (place: Place) => !centre || distanceKm(centre, place.coords) <= limit
  const limited = (ms: number) => AbortSignal.any([signal, AbortSignal.timeout(ms)])
  const named = async (text: string, ms: number) => (await searchPlaces(text, centre, limited(ms))).filter((p) => inReach(p) && isSameName(name, p.name))

  if (at) {
    // The position is known, so the search only adds what kind of place it is.
    const same = name === PIN ? undefined : (await named(name, KIND_MS).catch(() => []))[0]
    signal.throwIfAborted()
    const full = address || same?.address || ''
    return [{ key: 'exact', name, address: full, coords: at, type: same?.type ?? 'other', osmId: same?.id ?? null, where: full || `${at.lat.toFixed(5)}, ${at.lng.toFixed(5)}` }]
  }

  const written = new Set(words(address))
  const onItsStreet = (place: Place) => Number(words(place.address.split(', ')[0] ?? '').some((w) => written.has(w)))
  const plain = withoutKind(name)
  let found = await named(name, POSITION_MS)
  if (found.length === 0 && plain.length >= 3 && plain !== name) found = await named(plain, POSITION_MS)
  if (found.length > 0) {
    return found.sort((a, b) => onItsStreet(b) - onItsStreet(a))
      .map((p) => ({ key: p.id, name, address: p.address || address, coords: p.coords, type: p.type, osmId: p.id, where: p.address || address }))
  }
  const query = addressQuery(address)
  const street = query ? atAddress(address, (await searchPlaces(query, centre, limited(POSITION_MS), 'addresses')).filter(inReach), centre)[0] : undefined
  return street ? [{ key: street.id, name, address, coords: street.coords, type: 'other', osmId: null, where: `Around ${street.name}. Check the pin on the map.` }] : []
}

/** The place a Google Maps link leads to, as far as OpenStreetMap knows it. */
export async function readGooglePlace(link: string, near: Coords | null, signal: AbortSignal): Promise<GoogleAnswer> {
  let read = readGoogleLink(link)
  if (read.kind === 'short') {
    const target = await openShort(read.path, signal)
    read = target ? readGoogleLink(target) : { kind: 'unknown' }
  }
  if (read.kind === 'short') return { kind: 'unknown' }
  if (read.kind !== 'place') return read
  const { name, address } = read.place
  try {
    return { kind: 'place', name, address, places: await findPlace(read.place, near, signal) }
  } catch {
    signal.throwIfAborted()
    return { kind: 'place', name, address, places: [], isUnsearched: true }
  }
}
