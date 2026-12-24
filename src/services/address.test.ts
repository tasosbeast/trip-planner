import { expect, it } from 'vitest'
import { addressQuery, atAddress } from './address'
import type { Place } from './places'

const place = (name: string, address: string, lat = 0, lng = 0): Place => ({ id: name, name, address, coords: { lat, lng }, type: 'other' })
const NAIROBI = { lat: -1.3, lng: 36.8 }

it('leaves out what confuses the search', () => {
  expect(addressQuery('Bogani East Road, off Langata South Road, Karen, Nairobi, Kenya.')).toBe('Bogani East Road, Karen, Nairobi, Kenya')
  expect(addressQuery('Ερμού 25, Αθήνα 105 63')).toBe('Ερμού 25, Αθήνα')
  expect(addressQuery('4 Rama IV, Bangkok 10500, Thailand')).toBe('4 Rama IV, Bangkok, Thailand')
  expect(addressQuery('Off the Hook')).toBe('Off the Hook')
})

it('takes only places at the address, the street before what is on it', () => {
  const hostel = place('Bogani Hostels', 'Bogani East Road, Nairobi, Kenya', -1.354, 36.752)
  const street = place('Bogani East Road', 'Nairobi, Kenya', -1.353, 36.755)
  const other = place('Deerpark Karen', 'Warai South Road, Nairobi, Kenya', -1.303, 36.702)
  expect(atAddress('Bogani East Road, Karen, Nairobi, Kenya', [hostel, other, street], null)).toEqual([street, hostel])
  // Without a city it has to be near the trip.
  expect(atAddress('Bogani East Rd', [street], NAIROBI)).toEqual([street])
  expect(atAddress('Bogani East Road', [street], { lat: 38, lng: 23 })).toEqual([])
})

it('does not take an answer that only shares a number or a city', () => {
  expect(atAddress('Ερμού 25, Αθήνα', [place('25 de Mayo 105', 'Villa Maza, Argentina'), place('4', 'Αθήνα, Ελλάδα')], null)).toEqual([])
  expect(atAddress('Unknown Street 3, Nairobi, Kenya', [place('Nairobi Museum', 'Museum Hill, Nairobi, Kenya')], NAIROBI)).toEqual([])
  expect(atAddress('ΕΡΜΟΥ 25, ΑΘΗΝΑ', [place('Ερμού', 'Αθήνα, Ελλάδα')], null)).toHaveLength(1)
})
