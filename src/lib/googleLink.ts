import type { Coords } from './types'

export type GooglePlace = {
  name: string
  address: string
  /** Exactly where it is, when the link says so. */
  at: Coords | null
  /** Within a few kilometres of it. */
  around: Coords | null
}
/** 'short' has to be opened first to see where it leads. */
export type GoogleLink = { kind: 'short'; path: string } | { kind: 'place'; place: GooglePlace } | { kind: 'directions' } | { kind: 'unknown' }

const SHORT = /^https?:\/\/(?:maps\.app\.goo\.gl\/|goo\.gl\/maps\/)([\w-]{5,60})/i
const GOOGLE = /^(?:(?:www|maps)\.)?google\.(?:com|[a-z]{2}|com?\.[a-z]{2})$/
/** The name of a pin, which has only a position. */
export const PIN = 'Pinned place'

const POSITIONS = [[0, 1, 3, 2], [0, 2, 3, 1], [3, 2, 0, 1], [3, 1, 0, 2]] as const
const TURNS = [1, 0, 0, 3] as const

/** Google's number for a place starts with a cell of its S2 grid, which is at the place or a few kilometres from it. */
export function cellCentre(hex: string): Coords | null {
  const id = BigInt(hex)
  const face = Number(id >> 61n)
  if (id === 0n || face > 5) return null
  let turn = face & 1
  let i = 0
  let j = 0
  for (let shift = 59n; shift > 0n; shift -= 2n) {
    const step = Number((id >> shift) & 3n)
    const cell = POSITIONS[turn]?.[step] ?? 0
    i = i * 2 + (cell >> 1)
    j = j * 2 + (cell & 1)
    turn ^= TURNS[step] ?? 0
  }
  const onFace = (n: number) => {
    const s = (n + 0.5) / 2 ** 30
    return s >= 0.5 ? (4 * s * s - 1) / 3 : (1 - 4 * (1 - s) ** 2) / 3
  }
  const [u, v] = [onFace(i), onFace(j)]
  const [x, y, z] = ([[1, u, v], [-u, 1, v], [-u, -v, 1], [-1, -v, -u], [v, -1, -u], [v, u, -1]] as const)[face] ?? [0, 0, 0]
  const degrees = 180 / Math.PI
  return { lat: Math.atan2(z, Math.hypot(x, y)) * degrees, lng: Math.atan2(y, x) * degrees }
}

function coords(match: RegExpMatchArray | null | undefined): Coords | null {
  if (!match) return null
  const [lat, lng] = [Number(match[1]), Number(match[2])]
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null
}

function decode(text: string) {
  try {
    return decodeURIComponent(text.replace(/\+/g, ' '))
  } catch {
    return ''
  }
}

/** Google writes "Name, address", and only the address for a place without a name. */
function nameAndAddress(text: string) {
  // A plus code in front, such as "8FMM+HX8", is another way to write the position.
  const clean = text.replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/^[2-9CFGHJMPQRVWX]{4,8}\+[2-9CFGHJMPQRVWX]{2,3},?\s+/, '').replace(/\s+/g, ' ').trim()
  const [first = '', ...rest] = clean.split(/,\s|،\s/)
  // "Rambla Nova, 108, 43001 Tarragona" is a street with its number. With a street after the number, the first part is a name.
  if (/^\d+\p{L}?$/u.test(rest[0] ?? '') && /^(\d|$)/.test(rest[1] ?? '')) return { name: `${first} ${rest[0]}`, address: clean }
  return { name: first, address: rest.join(', ') }
}

/** The Google Maps link in a text, if there is one. Phones may put the name of the place in front of it. */
export function findGoogleLink(text: string): string | null {
  return text.match(/https?:\/\/\S+/gi)?.find((link) => {
    const url = URL.parse(link)
    return SHORT.test(link) || (url !== null && GOOGLE.test(url.hostname) && (url.hostname.startsWith('maps.') || url.pathname.startsWith('/maps')))
  }) ?? null
}

export function readGoogleLink(link: string): GoogleLink {
  const short = link.match(SHORT)
  if (short) return { kind: 'short', path: `${/^https?:\/\/goo/i.test(link) ? 'maps/' : ''}${short[1]}` }
  const url = findGoogleLink(link) && URL.parse(link)
  if (!url) return { kind: 'unknown' }
  const { pathname: path, searchParams: query } = url
  if (path.startsWith('/maps/dir') || query.has('daddr') || query.has('destination')) return { kind: 'directions' }

  const written = decode(path.match(/^\/maps\/(?:place|search)\/([^/@]+)/)?.[1] ?? '') || (query.get('q') ?? query.get('query') ?? '')
  const pin = coords(written.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/))
  const data = decode(path.replace(/\+/g, '%2B'))
  const at = coords(data.match(/!8m2!3d(-?[\d.]+)!4d(-?[\d.]+)/) ?? [...data.matchAll(/!3d(-?[\d.]+)!4d(-?[\d.]+)/g)].at(-1)) ?? pin
  const cell = (query.get('ftid') ?? data.match(/!1s(0x[\da-f]+:0x[\da-f]+)/i)?.[1] ?? '').match(/^0x[\da-f]{1,16}(?=:)/i)?.[0]
  const around = at ?? (cell ? cellCentre(cell) : null) ?? coords(path.match(/@(-?[\d.]+),(-?[\d.]+)/))
  // Without a name, a pin is written as its position: 47.49, 19.06 or 47°29'35.2"N 19°03'40.3"E.
  const { name, address } = pin || /^\d+°/.test(written) ? { name: PIN, address: '' } : nameAndAddress(written)
  if (!name && !at) return { kind: 'unknown' }
  return { kind: 'place', place: { name: name || PIN, address, at, around } }
}

