import { beforeAll, expect, it } from 'vitest'
import { loadAirports, type Airport } from '../../lib/airports'
import { readStay, readTickets } from './readTicket'

let airports: Airport[]
beforeAll(async () => { airports = await loadAirports() })
const read = (text: string, start = '2027-05-12', end = '2027-05-26') => readTickets(text, airports, start, end)

it('reads a boarding pass, ignoring boarding time and date of birth', () => {
  const [ticket, ...rest] = read(`BOARDING PASS
Passenger PAPADOPOULOU / ANNA   Date of birth 03 Feb 1990
Booking reference: XK42PL
Flight A3 750   Date 12 May 2027
Athens (ATH) to Lisbon (LIS)
Boarding 05:10  Gate B12
Departure 05:50   Arrival 08:20`)
  expect(rest).toEqual([])
  expect(ticket).toMatchObject({
    title: 'A3 750', bookingRef: 'XK42PL', startDate: '2027-05-12', startTime: '05:50', endDate: '2027-05-12', endTime: '08:20',
    from: 'Athens (ATH)', to: 'Lisbon (LIS)',
  })
  expect(ticket?.toCoords?.lat).toBeCloseTo(38.77, 1)
})

it('reads both flights of a return trip, landing the next day', () => {
  const tickets = read(`E-TICKET RECEIPT  ISSUED 02JAN27
RECORD LOCATOR ABC7DE
TG 947  ATH BKK  12MAY27  23:55  15:10 +1  Athens Bangkok
TG 946  BKK ATH  26MAY27  00:40  06:55  Bangkok Athens`)
  expect(tickets).toHaveLength(2)
  expect(tickets[0]).toMatchObject({ title: 'TG 947', from: 'Athens (ATH)', to: 'Bangkok (BKK)', startDate: '2027-05-12', startTime: '23:55', endDate: '2027-05-13', endTime: '15:10', bookingRef: 'ABC7DE' })
  expect(tickets[1]).toMatchObject({ title: 'TG 946', from: 'Bangkok (BKK)', to: 'Athens (ATH)', startDate: '2027-05-26', startTime: '00:40', endDate: '2027-05-26', endTime: '06:55' })
})

it('keeps a date printed above each flight with that flight', () => {
  const tickets = read(`Your trip
Wednesday, May 12, 2027
Flight EK210
Athens (ATH) 5:25 PM
Dubai (DXB) 10:50 PM
Thursday, May 13, 2027
Flight EK376
Dubai (DXB) 3:05 AM
Bangkok (BKK) 12:20 PM`)
  expect(tickets.map((t) => [t.title, t.startDate, t.startTime, t.endTime, t.to])).toEqual([
    ['EK 210', '2027-05-12', '17:25', '22:50', 'Dubai (DXB)'],
    ['EK 376', '2027-05-13', '03:05', '12:20', 'Bangkok (BKK)'],
  ])
})

it('reads Greek labels and months', () => {
  expect(read(`Κωδικός κράτησης: QWE45R
Πτήση: OA 220   12 Μαΐου 2027
ATH - JTR
Αναχώρηση 09:15 Άφιξη 10:00`)[0]).toMatchObject({
    title: 'OA 220', bookingRef: 'QWE45R', startDate: '2027-05-12', from: 'Athens (ATH)', startTime: '09:15', endTime: '10:00',
  })
})

it('leaves out what it cannot find instead of guessing', () => {
  expect(read('Thank you for your purchase. THE TOTAL AND ALL TAX 120 EUR. Printed 01/01/2020 at 10:22')).toEqual([])
  expect(read('')).toEqual([])
})

it('reads the dates and reference of a hotel booking', () => {
  expect(readStay(`Confirmation number: 4821993
Check-in   Wednesday 12 May 2027 (from 15:00)
Check-out  Saturday 15 May 2027 (until 11:00)`, '2027-05-12', '2027-05-15')).toEqual({
    bookingRef: '4821993', startDate: '2027-05-12', startTime: '15:00', endDate: '2027-05-15', endTime: '11:00',
  })
  expect(readStay('Hotel news', '2027-05-12', '2027-05-15')).toEqual({})
})
