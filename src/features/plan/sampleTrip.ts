import { noHours, type OpeningHours } from '../../lib/hours'
import { readHours } from '../../lib/readHours'
import type { Booking, Coords, ItemType, PlanItem, TravelMode, Trip } from '../../lib/types'

type Extra = { time?: string; notes?: string; cost?: number; by?: TravelMode; hours?: OpeningHours }

const item = (
  id: string, dayIndex: number | null, position: number, type: ItemType,
  title: string, coords: Coords | null, { time, notes, cost, by, hours }: Extra = {},
): PlanItem => ({
  id, dayIndex, position, type, title, coords,
  time: time ?? null, notes: notes ?? null, plannedCost: cost ?? null, travelMode: by ?? null,
  address: null, visitMinutes: null, hours: hours ?? null, link: null, bookingRef: null,
})

const ATHENS = { lat: 37.9363, lng: 23.9465 }
const LISBON = { lat: 38.77, lng: -9.1282 }

const booking = (id: string, kind: Booking['kind'], title: string, start: [string, string], end: [string, string], extra: Partial<Booking>): Booking => ({
  id, kind, title, startDate: start[0], startTime: start[1], endDate: end[0], endTime: end[1],
  from: null, to: null, fromCoords: null, toCoords: null, transferMode: null, address: null, coords: null, bookingRef: null, cost: null, link: null, notes: null, files: [], ...extra,
})

const hours = (text: string, checkedOn: string | null = '2026-12-20'): OpeningHours => ({ ...noHours(), ...readHours(text)?.hours, checkedOn })

/** Stand-in data for the design review. Costs and opening hours are invented. */
export const sampleTrip: Trip = {
  id: 'sample',
  name: 'Lisbon in May',
  startDate: '2027-05-12',
  endDate: '2027-05-15',
  currency: 'EUR',
  budget: null,
  ownerId: 'sample',
  skippedMeals: [],
  bookings: [
    booking('flight-out', 'flight', 'Athens to Lisbon', ['2027-05-12', '05:50'], ['2027-05-12', '08:20'], { from: 'Athens (ATH)', fromCoords: ATHENS, to: 'Lisbon (LIS)', toCoords: LISBON, cost: 14000, bookingRef: 'EXAMPLE' }),
    booking('hotel', 'stay', 'Guesthouse in Baixa', ['2027-05-12', '15:00'], ['2027-05-15', '11:00'], { coords: { lat: 38.7109, lng: -9.1383 }, address: 'Baixa, Lisbon, Portugal', cost: 31500 }),
    booking('flight-home', 'flight', 'Lisbon to Athens', ['2027-05-15', '19:10'], ['2027-05-16', '01:05'], { from: 'Lisbon (LIS)', fromCoords: LISBON, to: 'Athens (ATH)', toCoords: ATHENS, cost: 12500, transferMode: 'taxi' }),
  ],
  items: [
    item('castle', 0, 0, 'sight', 'São Jorge Castle', { lat: 38.7139, lng: -9.1335 }, { time: '10:00', cost: 3000, notes: 'Go early, before the queue builds', by: 'taxi' }),
    item('graca', 0, 1, 'sight', 'Miradouro da Graça', { lat: 38.7163, lng: -9.1316 }, { by: 'walk' }),
    item('alfama', 0, 2, 'food', 'Lunch in Alfama', { lat: 38.7115, lng: -9.13 }, { time: '13:30', cost: 4500, by: 'walk' }),
    item('comercio', 0, 3, 'sight', 'Praça do Comércio', { lat: 38.7075, lng: -9.1364 }, { by: 'tram' }),
    item('jeronimos', 1, 0, 'sight', 'Jerónimos Monastery', { lat: 38.6979, lng: -9.2068 }, { time: '09:30', cost: 3600, hours: hours('Tue-Sun 9:30-17:30, last entry 17:00, closed on Mondays') }),
    item('pasteis', 1, 1, 'food', 'Pastéis de Belém', { lat: 38.6975, lng: -9.2033 }, { cost: 1200, by: 'walk' }),
    item('tower', 1, 2, 'sight', 'Belém Tower', { lat: 38.6916, lng: -9.216 }, { by: 'walk' }),
    item('maat', 1, 3, 'sight', 'MAAT museum', { lat: 38.6959, lng: -9.1949 }, { time: '16:00', cost: 2200, by: 'bus', hours: hours('Wed-Mon 10:00-19:00, Tue closed') }),
    item('rossio', 2, 0, 'transport', 'Rossio station', { lat: 38.7143, lng: -9.1407 }, { time: '08:40', cost: 1000 }),
    item('pena', 2, 1, 'sight', 'Pena Palace', { lat: 38.7876, lng: -9.3906 }, { time: '10:30', cost: 4000, notes: 'Timed entry', by: 'train' }),
    item('regaleira', 2, 2, 'sight', 'Quinta da Regaleira', { lat: 38.7963, lng: -9.396 }, { cost: 3000, by: 'walk' }),
    item('roca', 2, 3, 'sight', 'Cabo da Roca at sunset', { lat: 38.7804, lng: -9.4989 }, { time: '19:45', notes: 'The sun sets at about 20:40', by: 'taxi' }),
    item('gulbenkian', 3, 0, 'sight', 'Gulbenkian Museum', { lat: 38.7372, lng: -9.1545 }, { time: '10:00', cost: 2800, hours: hours('Wed-Mon 10:00-18:00, Tue closed', null) }),
    item('timeout', 3, 1, 'food', 'Time Out Market', { lat: 38.707, lng: -9.146 }, { cost: 4000, by: 'metro' }),
    item('oceanario', null, 0, 'sight', 'Oceanário', { lat: 38.7635, lng: -9.0937 }, { notes: 'If it rains' }),
    item('lx', null, 1, 'other', 'LX Factory', { lat: 38.7035, lng: -9.1788 }),
    item('fado', null, 2, 'other', 'A fado night somewhere', null),
  ],
}
