import { isKnown, minutesOf, noHours, timeOf, type OpeningHours, type Stretch } from './hours'

type Token =
  | { kind: 'days'; days: number[] }
  | { kind: 'range'; stretch: Stretch }
  | { kind: 'closed' | 'open' | 'to' | 'and' | 'last' | 'holiday' }
  | { kind: 'time'; time: string }
  | { kind: 'break' }
  | { kind: 'season' }
  | { kind: 'other'; text: string }

const ALL = [0, 1, 2, 3, 4, 5, 6]
const plain = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()

/** English and Greek, without accents. Monday first. */
const DAYS = [
  /^(mo|mon|mondays?|δε|δευ|δευτερ(α|ες))$/, /^(tu|tue|tues|tuesdays?|τρ|τρι|τριτ(η|ες))$/, /^(we|wed|weds|wednesdays?|τε|τετ|τεταρτ(η|ες))$/,
  /^(th|thu|thur|thurs|thursdays?|πε|πεμ|πεμπτ(η|ες))$/, /^(fr|fri|fridays?|πα|παρ|παρασκευ(η|ες))$/,
  /^(sa|sat|saturdays?|σα|σαβ|σαββατ(ο|α))$/, /^(su|sun|sundays?|κυ|κυρ|κυριακ(η|ες))$/,
]
const MONTH = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december|summer|winter|καλοκαιρι|χειμωνας|(ιανουαρι|φεβρουαρι|μαρτι|απριλι|μαι|ιουνι|ιουλι|αυγουστ|σεπτεμβρι|οκτωβρι|νοεμβρι|δεκεμβρι)(ος|ου))$/

const CLOCK = String.raw`(\d{1,2})(?:[:.](\d{2}))?` + String.raw`(?:\s*([ap])\.?\s?m\b\.?|\s*([πμ])\.?\s?μ(?!\p{L})\.?)?`
const DASH = String.raw`\s*(?:-(?:\s?-)*|\bto\b|\buntil\b|(?<!\p{L})(?:εως|μεχρι)(?!\p{L}))\s*`
const RANGE = new RegExp(`^${CLOCK}${DASH}${CLOCK}(?!\\d)`, 'u')
const ONE = new RegExp(`^${CLOCK}(?!\\d)`, 'u')

type Half = 'am' | 'pm' | null
const halfOf = (latin?: string, greek?: string): Half => (latin === 'a' || greek === 'π' ? 'am' : latin === 'p' || greek === 'μ' ? 'pm' : null)

function time(hour: string, minute: string | undefined, half: Half): string | null {
  let h = Number(hour)
  const m = Number(minute ?? 0)
  if (half && (h < 1 || h > 12)) half = null
  if (half) h = (h % 12) + (half === 'pm' ? 12 : 0)
  if (h > 24 || m > 59 || (h === 24 && m > 0)) return null
  return timeOf(h * 60 + m)
}

function readRange(m: RegExpExecArray): Stretch | null {
  const [, h1 = '', m1, a1, g1, h2 = '', m2, a2, g2] = m
  let first = halfOf(a1, g1)
  const second = halfOf(a2, g2)
  if (!first && second && Number(h1) <= 12) {
    // "9:30 - 11:30 AM" is one half of the day, "9 - 5 PM" is not.
    const [from, to] = [Number(h1) % 12 * 60 + Number(m1 ?? 0), Number(h2) % 12 * 60 + Number(m2 ?? 0)]
    first = from < to ? second : second === 'pm' ? 'am' : 'pm'
  }
  const from = time(h1, m1, first)
  let to = time(h2, m2, second)
  // "9 - 5" on a sign means the afternoon.
  if (!first && !second && !m1 && !m2 && Number(h2) <= Number(h1) && Number(h2) < 12) to = time(String(Number(h2) + 12), undefined, null)
  return from && to ? [from, to] : null
}

function tokenize(text: string): Token[] {
  const tokens: Token[] = []
  let rest = plain(text)
    .replace(/[‐‑‒–—―−~]/g, '-').replace(/[\u00a0\u2009\u202f]/g, ' ')
    .replace(/\bnoon\b|\bmidday\b/g, '12:00').replace(/\bmidnight\b|μεσανυχτα/g, '24:00')
  const hasWeekend = /\b(sa|su|sat|sun|saturdays?|sundays?|weekends?)\b|σαβ|κυρ|σ\/κ/.test(rest)
  const patterns: [RegExp, (m: RegExpExecArray) => Token | null][] = [
    [/^[ \t\r]+/, () => null],
    [/^(;|\n|\|\|)/, () => ({ kind: 'break' })],
    [/^(24\s*\/\s*7|24\s*(h|hrs?|hours|ωρες|ωρο)(?!\p{L})|open 24 hours|always open|all day|(το |ολο το )?24ωρο|ολο το 24ωρο|παντα ανοιχτο)/u, () => ({ kind: 'range', stretch: ['00:00', '00:00'] })],
    [/^\d{3,}/, (m) => ({ kind: 'other', text: m[0] })],
    [RANGE, (m) => { const stretch = readRange(m); return stretch ? { kind: 'range', stretch } : { kind: 'other', text: m[0] } }],
    [/^(last|final) (entry|admission|entrance|tickets?)|^τελευταια (εισοδος|εισιτηρια)/, () => ({ kind: 'last' })],
    [/^(ph|public holidays?|bank holidays?|holidays?|αργιες|επισημες αργιες)(?!\p{L})/u, () => ({ kind: 'holiday' })],
    [/^(closed|closes all day|off|κλειστ(ο|α|οι))(?!\p{L})/u, () => ({ kind: 'closed' })],
    [/^(every day|everyday|daily|all week|7 days( a week)?|καθε μερα|ολες τις μερες)(?!\p{L})/u, () => ({ kind: 'days', days: ALL })],
    [/^καθημεριν(α|ες)/, () => ({ kind: 'days', days: hasWeekend ? [0, 1, 2, 3, 4] : ALL })],
    [/^weekdays?\b/, () => ({ kind: 'days', days: [0, 1, 2, 3, 4] })],
    [/^(weekends?\b|σαββατοκυριακ(ο|α)|σ\/κ)/, () => ({ kind: 'days', days: [5, 6] })],
    [/^(-|to\b|through\b|thru\b|(εως|μεχρι|με)(?!\p{L}))/u, () => ({ kind: 'to' })],
    [/^(,|&|\+(?!\p{L})|\/|and\b|και(?!\p{L}))/u, () => ({ kind: 'and' })],
    [/^\p{L}+\.?/u, (m) => {
      const word = m[0].replace('.', '')
      const day = DAYS.findIndex((d) => d.test(word))
      return day >= 0 ? { kind: 'days', days: [day] } : MONTH.test(word) ? { kind: 'season' } : { kind: 'other', text: word }
    }],
    [ONE, (m) => { const at = time(m[1] ?? '', m[2], halfOf(m[3], m[4])); return at && (m[2] || m[3] || m[4]) ? { kind: 'time', time: at } : { kind: 'other', text: m[0] } }],
    [/^[:.()"'•·*]/, () => null],
    [/^./su, (m) => ({ kind: 'other', text: m[0] })],
  ]
  while (rest) {
    for (const [pattern, make] of patterns) {
      const m = pattern.exec(rest)
      if (!m) continue
      const token = make(m)
      if (token) tokens.push(token)
      rest = rest.slice(m[0].length)
      break
    }
  }
  return tokens
}

/** Monday to Friday, or over the end of the week, like Friday to Monday. */
const daySpan = (from: number, to: number) => ALL.map((i) => (from + i) % 7).slice(0, ((to - from + 7) % 7) + 1)

function isTangled(day: Stretch[]): boolean {
  const spans = day.map(([a, b]) => [minutesOf(a), minutesOf(b) <= minutesOf(a) ? minutesOf(b) + 1440 : minutesOf(b)] as const).sort((a, b) => a[0] - b[0])
  return spans.some((span, i) => i > 0 && span[0] < spans[i - 1]![1])
}

export type ReadHours = {
  hours: OpeningHours
  /** It changes with the season, so the days found may be those of another part of the year. */
  seasonal: boolean
  /** Words that were not understood. */
  unread: string[]
}

/** Finds opening hours in text copied from a website, a map or a sign. null when there are none. */
export function readHours(text: string): ReadHours | null {
  const tokens = tokenize(text.slice(0, 4000))
  const hours = noHours()
  const unread: string[] = []
  let seasonal = false
  let days: number[] = []
  /** The days have their hours, so another day starts a new line. */
  let answered = false
  /** Hours written before their days. */
  let waiting: Stretch[] | null = null
  let found = false
  let hoursFirst = false
  /** Something like hours stood after the days, but could not be read. */
  let garbled = false
  /** Days already written by this group. More times add to them instead of replacing them. */
  let fresh = true

  const give = (stretch: Stretch | null) => {
    if (days.length === 0) {
      waiting = stretch ? [...(waiting ?? []), stretch] : []
      return
    }
    for (const day of days) hours.week[day] = stretch ? [...(fresh ? [] : hours.week[day] ?? []), stretch] : []
    fresh = false
    answered = true
    found = true
  }

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!
    const next = tokens[i + 1]
    if (token.kind === 'other' && /\d/.test(token.text)) garbled = true
    if (token.kind === 'days') {
      // A line that could not be read must not take the hours of the next one.
      if (answered || (garbled && days.length > 0)) { days = []; answered = false; fresh = true }
      garbled = false
      let named = token.days
      const end = tokens[i + 2]
      if (next?.kind === 'to' && end?.kind === 'days') {
        named = daySpan(token.days[0]!, end.days.at(-1)!)
        i += 2
      }
      days = [...new Set([...days, ...named])]
      const more = tokens[i + 1]?.kind === 'and' && tokens[i + 2]?.kind === 'days'
      if (waiting && !more && tokens[i + 1]?.kind !== 'range') {
        const held: Stretch[] = waiting
        waiting = null
        if (held.length === 0) give(null)
        else held.forEach(give)
      }
    } else if (token.kind === 'range') {
      if (tokens[i - 1]?.kind === 'holiday' && tokens[i - 2]?.kind !== 'and') hours.note = 'Different hours on public holidays'
      else {
        if (!found && days.length === 0) hoursFirst = true
        else if (hoursFirst && answered) {
          days = []
          answered = false
          fresh = true
        }
        give(token.stretch)
      }
    } else if (token.kind === 'closed') {
      let ahead = i + 1
      while (tokens[ahead]?.kind === 'other') ahead++
      if (tokens[i - 1]?.kind === 'holiday' || tokens[ahead]?.kind === 'holiday') {
        hours.note = 'Closed on public holidays'
        if (tokens[ahead]?.kind === 'holiday') i = ahead
      } else if ((answered || days.length === 0) && tokens[ahead]?.kind === 'days') {
        // "Closed on Mondays" after the hours of the other days.
        days = []
        answered = false
        fresh = true
        waiting = []
      } else give(null)
    } else if (token.kind === 'last') {
      const at = tokens.slice(i + 1, i + 5).find((t) => t.kind === 'time' || t.kind === 'range')
      if (at?.kind === 'time') hours.lastEntry = at.time
    } else if (token.kind === 'season') seasonal = true
    else if (token.kind === 'other' && !/^(open|opening|hours?|on|from|the|at|is|are|ανοιχτ(ο|α)|ωραριο|ωρες|απο|στις|τις|τη|την|the)$/.test(token.text)) unread.push(token.text)
  }
  // Hours without any day are for every day.
  const held = waiting as Stretch[] | null
  if (held && !found) {
    hours.week = ALL.map(() => [...held])
    found = true
  }
  // Stretches that overlap are two lines mixed up.
  hours.week = hours.week.map((day) => (day && isTangled(day) ? null : day))
  return found && isKnown(hours) ? { hours, seasonal, unread } : null
}

/**
 * Reads the opening_hours tag of OpenStreetMap. Anything it cannot say exactly in a week is
 * left out and kept as a note, because half an answer would look like a whole one.
 */
export function readOsmHours(tag: string): OpeningHours {
  const hours = noHours()
  const giveUp = { ...hours, note: `OpenStreetMap says: ${tag.slice(0, 300)}` }
  const read = readHours(tag)
  if (!read || read.seasonal || read.unread.length > 0 || /["+[\]]|\d{4}|week|sun(rise|set)|dawn|dusk|SH/.test(tag.replace(/\b\d\d:\d\d\b/g, ''))) return giveUp
  // The tag lists when it is open. Days it leaves out are closed.
  return { ...read.hours, week: read.hours.week.map((day) => day ?? []) }
}
