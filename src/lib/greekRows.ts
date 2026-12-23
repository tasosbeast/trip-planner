import type { Row } from './photoHours'

/**
 * Greek hours in a picture need several readings. Next to Greek letters a 5 or an 8 is taken for δ,
 * and next to Latin ones "μ.μ." becomes "p.p." and "π.μ." becomes "11.p.". So the digits come from a
 * reading in English, morning or afternoon from one that knows only digits, π and μ, and the day
 * from the usual one.
 */
export type GreekReadings = { usual: Row[]; again: Row[]; english: Row[]; halves: Row[] }

const DAY_NAMES = ['Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο', 'Κυριακή']
const plain = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)))
    row = next
  }
  return row[b.length]!
}

/** Puts right a day with one wrong letter, like "Ἱετάρτη". */
export const mendDays = (text: string) => text.replace(/[\p{L}\p{M}]{4,}/gu, (word) => {
  const near = DAY_NAMES.filter((day) => distance(plain(word), plain(day)) <= 1)
  return near.length === 1 ? near[0]! : word
})

const HAS_DAY = new RegExp(DAY_NAMES.map(plain).join('|'))
export const looksGreek = (rows: Row[]) => rows.some(({ text }) => HAS_DAY.test(plain(mendDays(text))) || /\d\s?[πμµ]\.?\s?[μµ]/u.test(text))

const NUMBER = String.raw`(?<![\d:.])(\d{1,2})(?:[:.](\d{2}))?(?!\d|\p{L}?:)`
/** What is left of π.μ. or μ.μ. when it is misread. */
const SMUDGE = String.raw`([^—–=~-]{0,8}?)`
const RANGE = new RegExp(`${NUMBER}${SMUDGE}\\s*[—–=~-]+\\s*:?${NUMBER}`, 'u')

type Times = { from: string; to: string; /** Letters after the first time. */ smudged: boolean; /** Where in the row it starts. */ at: number }
function timesIn(text: string): Times | null {
  // "8-00" is a colon read as a dash.
  const m = RANGE.exec(text.replace(/(?<![\d:.])(\d{1,2})-(00|15|30|45)(?!\d)/g, '$1:$2'))
  if (!m || Number(m[1]) > 24 || Number(m[4]) > 24 || Number(m[2] ?? 0) > 59 || Number(m[5] ?? 0) > 59) return null
  const at = (hour = '', minute?: string) => (minute ? `${hour}:${minute}` : hour)
  return { from: at(m[1], m[2]), to: at(m[4], m[5]), smudged: /[\p{L}\d]/u.test(m[3] ?? ''), at: m.index }
}

/** On a clock of twelve hours, which starts at 12. */
const inMinutes = (time: string) => { const [h = 0, m = 0] = time.split(':').map(Number); return (h % 12) * 60 + m }

type Halves = [from: string, to: string]
const half = (run: string) => (run.includes('π') ? 'AM' : 'PM')
function halvesIn(text: string): Halves | null {
  const clean = text.replace(/µ/g, 'μ')
  // It can start with what is left of a day.
  const m = /^(.*)[—–-].*?([πμ][πμ.\s]*)$/.exec(clean.replace(/^[πμ]+\s/, ''))
  return m ? [/[πμ]/.test(m[1] ?? '') ? half(m[1] ?? '') : '', half(m[2] ?? '')] : null
}

const sameRow = (rows: Row[], row: Row) => rows.find((r) => Math.abs(r.middle - row.middle) < Math.max(r.height, row.height) / 2)
/** A line that names a day but whose hours are lost. The digit tells the reader that hours stood here. */
const lost = (day: string) => `${day} 0`

/** The best reading of each line, and a second one that differs where the readings do not agree. */
export function mergeGreek({ usual, again, english, halves }: GreekReadings): [string, string] {
  const pairs = usual.map((row): [string, string] => {
    const [digits, letters, other] = [sameRow(english, row), sameRow(halves, row), sameRow(again, row)]
    const text = mendDays(row.text)
    const backup: [string, string] = [text, mendDays(other?.text ?? '')]
    if (/κλειστ|24\s?ωρ|24\/7/.test(plain(text)) || /\d.*[,;&].*\d/.test(row.text)) return backup
    // An English line in the same picture.
    if (!HAS_DAY.test(plain(text)) && /\d\s?[ap]\.?m/i.test(row.text)) return backup

    const found = [digits, letters, row, other].flatMap((r) => {
      const times = r && timesIn(r.text)
      return times ? [{ row: r, ...times }] : []
    })
    const without = digits && !timesIn(digits.text)?.smudged && ![letters, row].some((r) => /\d.*[πμµ]/u.test(r?.text ?? ''))
    const side: Halves | null = (letters && halvesIn(letters.text)) ?? halvesIn(row.text) ?? (other ? halvesIn(other.text) : null) ?? (without ? ['', ''] : null)
    // There is no 0:30 π.μ., so that was another digit.
    const read = found.filter((r) => !side?.[1] || [r.from, r.to].every((t) => parseInt(t) >= 1 && parseInt(t) <= 12))
    const best = read[0]
    const before = (x: number) => mendDays(row.words.filter((w) => (w.bbox.x0 + w.bbox.x1) / 2 < x).map((w) => w.text).join(' '))
    if (!best || !side) {
      const day = DAY_NAMES.find((d) => text.includes(d))
      return day && /[πμµ]|\d/u.test(row.text.replace(day, '')) && !timesIn(row.text) ? [lost(day), lost(day)] : backup
    }
    let length = 0
    const first = best.row.words.find((w) => (length += w.text.length + 1) > best.at)
    const day = before(first?.bbox.x0 ?? 0)
    const line = ({ from, to }: Times) => `${day} ${from} ${side[0]} - ${to} ${side[1]}`
    const against = read.find((r) => r.from !== best.from || r.to !== best.to)
    // The first half of the day may be left out, as in "5:00–9:00 μ.μ.", but not missed.
    const allDay = side[0] === side[1] && side[1] !== '' && inMinutes(best.to) <= inMinutes(best.from)
    const unsure = best.row !== digits || allDay || parseInt(best.from) === 0 || (best.smudged && !side[0] && side[1] !== '')
    return [line(best), unsure ? lost(day) : line(against ?? best)]
  })
  return [pairs.map((p) => p[0]).join('\n'), pairs.map((p) => p[1]).join('\n')]
}
