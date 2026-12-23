import { expect, it } from 'vitest'
import { looksGreek, mendDays, mergeGreek } from './greekRows'
import { compareReadings, toRows } from './photoHours'

/** Lines as they are really read, each word placed after the one before it. */
const rows = (...lines: string[]) => toRows(lines.flatMap((line, i) => line.split(' ').map((text, j) => ({ text, bbox: { x0: j * 100, x1: j * 100 + 90, y0: i * 40, y1: i * 40 + 20 } }))))
const read = (usual: string, english: string, halves: string, again = usual) => {
  const hours = compareReadings(...mergeGreek({ usual: rows(usual), again: rows(again), english: rows(english), halves: rows(halves) }))
  return hours && { day: hours.hours.week.find((d) => d !== null), index: hours.hours.week.findIndex((d) => d !== null), doubtful: hours.doubtful }
}

it('takes digits from the English reading and the half of the day from the Greek one', () => {
  expect(read('Δευτέρα 9 π.μ.--ὃὂ μ.μ.', 'AeuTEpa 9 M.u.—5 P.M.', 'μπ 9 π.μ.-- μ.μ.')).toEqual({ day: [['09:00', '17:00']], index: 0, doubtful: [] })
  expect(read('Τρίτη 12:00 p.p.—12:00 171.1.', 'Tpitn 12:00 p.p.—12:00 17.11.', 'π 12:00 μ.μ.--12:00 π.μ.')).toEqual({ day: [['12:00', '00:00']], index: 1, doubtful: [] })
  expect(read('Κυριακή Ί:00--11:00 μ.μ.', 'Kuplakni 1:00-11:00 p.p.', 'μπ 1:00--11:00 μ.μ.')).toEqual({ day: [['13:00', '23:00']], index: 6, doubtful: [] })
})

it('points out a day where the digits differ', () => {
  expect(read('Πέμπτη 10:00 π.µ.--5-00 p.p.', 'Hépmy 10:00 7r.pn.—8:00 p.p.', 'πμπ 10:00 π.μ.--5-00 μ.μ.')).toEqual({ day: [['10:00', '20:00']], index: 3, doubtful: [3] })
})

it('points out hours that make no sense', () => {
  expect(read('Τρίτη 0:00 π.µ.--3:00 μ.μ.', 'Tpit 0:00 J.1.—3:00 LLL.', 'π 9:00 π.μ.--3:00 μ.μ.')).toEqual({ day: [['09:00', '15:00']], index: 1, doubtful: [1] })
  expect(read('Τρίτη 8:00 μ.μ.-7:00 μ.μ.', 'Tpit 8:00 p.p.—7:00 p.p.', 'π 8:00 μ.μ.--7:00 μ.μ.')?.doubtful).toEqual([1])
})

it('leaves a day out when its hours are lost, without using those of the next line', () => {
  const texts = mergeGreek({ usual: rows('Δευτέρα 9π.μ.-δ μ.μ.', 'Τρίτη 9:00 π.μ.-3:00 μ.μ.'), again: [], english: rows('Acgutépa CRITIC', 'Tpit 9:00 m.p.—3:00 p.p.'), halves: rows('9π.μ.- μ.μ.', '9:00 π.μ.-3:00 μ.μ.') })
  expect(compareReadings(...texts)?.hours.week.slice(0, 2)).toEqual([null, [['09:00', '15:00']]])
})

it('reads 24-hour times and closed days', () => {
  expect(read('Σάββατο ο7:00--19:15', 'Tapparo 07:00-19:15', '7:00--19:15')).toMatchObject({ day: [['07:00', '19:15']], index: 5 })
  expect(read('Κυριακὴ Κλειστὰ', 'Kupiakn KAgio1a', 'π')).toEqual({ day: [], index: 6, doubtful: [] })
})

it('leaves an English line of the same picture alone', () => {
  expect(read('Thursday 10 AM-4 PM', 'Thursday 10 AM-4 PM', '10 μ-4 μ')).toEqual({ day: [['10:00', '16:00']], index: 3, doubtful: [] })
})

it('knows Greek, and days with one wrong letter', () => {
  expect(mendDays('Ἱετάρτη Τρίπη Κυριακὴ')).toBe('Τετάρτη Τρίτη Κυριακή')
  expect(looksGreek(rows('Τρίπη x'))).toBe(true)
  expect(looksGreek(rows('Monday 9 AM-5 PM', 'Tuesday closed'))).toBe(false)
})
