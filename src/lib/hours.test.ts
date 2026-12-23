import { describe, expect, it } from 'vitest'
import { dayText, firstFit, noHours, openings, parseStored, type OpeningHours } from './hours'
import { readHours, readOsmHours } from './readHours'

const week = (text: string) => readHours(text)?.hours.week.map(dayText)
const all = (day: string) => Array.from({ length: 7 }, () => day)
const days = (weekdays: string, saturday: string, sunday: string) => [...Array.from({ length: 5 }, () => weekdays), saturday, sunday]

describe('reading hours from text', () => {
  it.each([
    ['Mon–Fri 9:00–17:00, Sat closed', days('09:00 to 17:00', 'Closed', 'Not known')],
    ['Open daily 9am - 5.30pm', all('09:00 to 17:30')],
    ['9:00 - 17:00', all('09:00 to 17:00')],
    ['9 - 5', all('09:00 to 17:00')],
    ['Open 24 hours', all('Open all day')],
    ['Daily 10:00-18:00, closed on Mondays', ['Closed', ...Array.from({ length: 6 }, () => '10:00 to 18:00')]],
    ['Closed Mondays. Tuesday to Sunday 10:00-18:00', ['Closed', ...Array.from({ length: 6 }, () => '10:00 to 18:00')]],
    ['Tuesday - Sunday: 10am to 6pm (last admission 5:30pm)', ['Not known', ...Array.from({ length: 6 }, () => '10:00 to 18:00')]],
    ['Weekdays 8:00–14:00 & 17:00–21:00; weekends 9:00–14:00', days('08:00 to 14:00 and 17:00 to 21:00', '09:00 to 14:00', '09:00 to 14:00')],
    ['10:00-18:00 Monday to Saturday, 11:00-16:00 Sunday', days('10:00 to 18:00', '10:00 to 18:00', '11:00 to 16:00')],
    ['Fri-Mon 20:00–02:00', ['20:00 to 02:00', 'Not known', 'Not known', 'Not known', '20:00 to 02:00', '20:00 to 02:00', '20:00 to 02:00']],
    ['Δευτέρα έως Παρασκευή 08:00–20:00, Σάββατο 09:00–15:00, Κυριακή κλειστά', days('08:00 to 20:00', '09:00 to 15:00', 'Closed')],
    ['Καθημερινά 9 π.μ. - 5 μ.μ.', all('09:00 to 17:00')],
    ['Καθημερινές 9:00-17:00, Σαββατοκύριακο 10:00-15:00', days('09:00 to 17:00', '10:00 to 15:00', '10:00 to 15:00')],
  ])('%s', (text, expected) => expect(week(text)).toEqual(expected))

  it('reads the list Google Maps shows, starting on any day', () => {
    expect(week('Wednesday\n9 AM–5 PM\nThursday\n9 AM–5 PM\nFriday\n9:30–11:30 AM, 2–6 PM\nSaturday\n6 PM–1 AM\nSunday\nClosed\nMonday\nOpen 24 hours\nTuesday\n9 AM–12 AM'))
      .toEqual(['Open all day', '09:00 to 00:00', '09:00 to 17:00', '09:00 to 17:00', '09:30 to 11:30 and 14:00 to 18:00', '18:00 to 01:00', 'Closed'])
    expect(week('Τετάρτη 9 π.μ.–5 μ.μ.\nΠέμπτη Κλειστά')?.slice(2, 4)).toEqual(['09:00 to 17:00', 'Closed'])
  })

  it('leaves a line it cannot read unknown, instead of giving it the next one', () => {
    expect(week('Friday 53 oi 01\nSaturday 10 AM–6 PM\nSunday\nClosed')?.slice(4)).toEqual(['Not known', '10:00 to 18:00', 'Closed'])
    expect(week('Thursday 9 AM–5 PM\n9:30–11:30 AM\nFriday 2–6 PM')?.slice(3, 5)).toEqual(['Not known', '14:00 to 18:00'])
    expect(week('Τρίτη 9:00 π.μ.--5:00 μ.μ.')?.[1]).toBe('09:00 to 17:00')
  })

  it('finds last entry and holidays, and says when hours change with the season', () => {
    expect(readHours('Daily 9:00-18:00, last entry 17:30. Closed on public holidays')).toMatchObject({ hours: { lastEntry: '17:30', note: 'Closed on public holidays' }, seasonal: false })
    expect(readHours('April to September: daily 9:00-19:00')?.seasonal).toBe(true)
  })

  it.each(['', 'A lovely museum by the river', 'Rua 12, 1200-123 Lisboa', 'Tickets 15 EUR'])('finds nothing in “%s”', (text) => expect(readHours(text)).toBeNull())
})

describe('OpenStreetMap', () => {
  it('takes days that are left out as closed', () => {
    expect(readOsmHours('Tu-Su 10:00-18:00').week.map(dayText)).toEqual(['Closed', ...Array.from({ length: 6 }, () => '10:00 to 18:00')])
    expect(readOsmHours('Mo-Fr 09:30-13:00,15:00-19:00;Sa 10:00-13:00,15:00-19:00').week.map(dayText)).toEqual(days('09:30 to 13:00 and 15:00 to 19:00', '10:00 to 13:00 and 15:00 to 19:00', 'Closed'))
    expect(readOsmHours('Mo-Su,PH 09:00-24:00; PH off')).toMatchObject({ note: 'Closed on public holidays', week: Array.from({ length: 7 }, () => [['09:00', '00:00']]) })
    expect(readOsmHours('24/7').week.map(dayText)).toEqual(all('Open all day'))
  })

  it.each(['Mo-Su 08:00-18:00; Apr 10-15 off; Jun 08:00-14:00', 'sunrise-sunset', 'Mo-Su 10:00+', 'Mo[1] 10:00-12:00', '"by appointment"', 'Mo-Fr 10:00-18:00; SH off'])('does not guess at %s', (tag) => {
    const hours = readOsmHours(tag)
    expect(hours.week.every((d) => d === null)).toBe(true)
    expect(hours.note).toContain(tag)
  })
})

describe('when a visit fits', () => {
  // 2027-05-10 is a Monday.
  const hours: OpeningHours = { ...noHours(), week: [[], [['09:00', '13:00'], ['15:00', '18:00']], [['20:00', '02:00']], null, null, null, null], lastEntry: null, closedOn: ['2027-05-18'] }
  it('knows closed, unknown and split days', () => {
    expect(openings(hours, '2027-05-10')).toEqual([])
    expect(openings(hours, '2027-05-13')).toBeNull()
    expect(openings(null, '2027-05-13')).toBeNull()
    expect(openings(hours, '2027-05-18')).toEqual([])
    const tuesday = openings(hours, '2027-05-11')!
    expect(firstFit(tuesday, 0, 90)).toBe(9 * 60)
    expect(firstFit(tuesday, 12 * 60, 90)).toBe(15 * 60)
    expect(firstFit(tuesday, 17 * 60, 90)).toBeNull()
  })
  it('goes past midnight, and keeps to the last entry of the day', () => {
    expect(firstFit(openings(hours, '2027-05-12')!, 24 * 60, 60)).toBe(24 * 60)
    const strict = openings({ ...hours, lastEntry: '16:30' }, '2027-05-11')!
    expect(firstFit(strict, 12 * 60, 60)).toBe(12 * 60)
    expect(firstFit(strict, 16 * 60 + 40, 30)).toBeNull()
  })
  it('ignores stored data that makes no sense', () => {
    expect(parseStored({ week: [1] })).toBeNull()
    expect(parseStored('x')).toBeNull()
    expect(parseStored({ ...hours, week: [[['9', '10']], ...hours.week.slice(1)], lastEntry: 5 })).toMatchObject({ week: [null, ...hours.week.slice(1)], lastEntry: null })
  })
})
