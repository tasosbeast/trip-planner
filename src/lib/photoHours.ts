import { readHours, type ReadHours } from './readHours'

export type Word = { text: string; bbox: { x0: number; y0: number; x1: number; y1: number } }

export type Row = { middle: number; height: number; words: Word[]; text: string }

/** Puts words back in the rows they stand in: days and hours are often read as two columns. */
export function toRows(words: Word[]): Row[] {
  const rows: Omit<Row, 'text'>[] = []
  for (const word of [...words].sort((a, b) => a.bbox.y0 - b.bbox.y0)) {
    const middle = (word.bbox.y0 + word.bbox.y1) / 2
    const height = word.bbox.y1 - word.bbox.y0
    const row = rows.find((r) => Math.abs(r.middle - middle) < Math.max(r.height, height) / 2)
    if (row) row.words.push(word)
    else rows.push({ middle, height, words: [word] })
  }
  return rows.sort((a, b) => a.middle - b.middle).map((row) => {
    const inOrder = row.words.sort((a, b) => a.bbox.x0 - b.bbox.x0)
    return { ...row, words: inOrder, text: inOrder.map((w) => w.text).join(' ') }
  })
}

export const textOf = (rows: Row[]) => rows.map((r) => r.text).join('\n')

/** Greek and Latin letters that look the same get mixed up around AM and PM. */
const tidy = (text: string) => text.normalize('NFKC')
  .replace(/(\d\s*)[ΑA][ΜM](?!\p{L})/gu, '$1AM').replace(/(\d\s*)[ΡP][ΜM](?!\p{L})/gu, '$1PM')
  .replace(/(\d\s*)p\.\s?p\.?(?!\p{L})/gu, '$1μ.μ.')

export type PhotoHours = ReadHours & { /** Days to compare with the picture, Monday is 0. */ doubtful: number[] }

/**
 * Compares two readings of the same picture. A misread digit still looks like a time,
 * so days where they differ are pointed out.
 */
export function compareReadings(first: string, second: string): PhotoHours | null {
  const [a, b] = [readHours(tidy(first)), readHours(tidy(second))]
  const main = a ?? b
  if (!main) return null
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y)
  const week = main.hours.week.map((day, i) => day ?? b?.hours.week[i] ?? null)
  const doubtful = week.flatMap((day, i) => (day && !same(a?.hours.week[i], b?.hours.week[i]) ? [i] : []))
  return { ...main, hours: { ...main.hours, week, lastEntry: main.hours.lastEntry ?? b?.hours.lastEntry ?? null }, doubtful }
}
