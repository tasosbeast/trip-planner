/* global URL, console */
// Writes the airport list the app searches. Run again to refresh it: node scripts/airports.mjs
import { writeFileSync } from 'node:fs'
import { findAirports } from 'airport-data-js'

// The source names the municipality an airport stands in. These are the places people fly to.
const CITIES = {
  ATH: 'Athens', ADB: 'Izmir', BRU: 'Brussels', MXP: 'Milan', LIN: 'Milan', LYS: 'Lyon', MRS: 'Marseille', LIL: 'Lille',
  FLR: 'Florence', GOA: 'Genoa', VCE: 'Venice', VRN: 'Verona', NAP: 'Naples', TRN: 'Turin', OTP: 'Bucharest', ZAG: 'Zagreb',
  SKP: 'Skopje', TIA: 'Tirana', LJU: 'Ljubljana', LEJ: 'Leipzig', GRZ: 'Graz', CGN: 'Cologne', BSL: 'Basel', SAW: 'Istanbul',
  MLA: 'Malta', MAH: 'Menorca', FUE: 'Fuerteventura', ACE: 'Lanzarote', JTR: 'Santorini', KUL: 'Kuala Lumpur', SZB: 'Kuala Lumpur',
  DPS: 'Bali', LOP: 'Lombok', USM: 'Koh Samui', MPH: 'Boracay', KNO: 'Medan', GOI: 'Goa', GOX: 'Goa', ISB: 'Islamabad',
  SDJ: 'Sendai', NGO: 'Nagoya', MFM: 'Macau', VVO: 'Vladivostok', MRU: 'Mauritius', SEZ: 'Seychelles', RUN: 'Réunion',
  CFU: 'Corfu', CHQ: 'Chania', VOL: 'Volos', JSH: 'Sitia', KGS: 'Kos', SMI: 'Samos', JKH: 'Chios', AOK: 'Karpathos', EFL: 'Kefalonia',
  CCS: 'Caracas', MVD: 'Montevideo', SJD: 'Los Cabos', VRA: 'Varadero', HNL: 'Honolulu',
}
const city = (a) => CITIES[a.iata] ?? (a.city ?? '').replace(/\s*\(.*$/, '').replace(/^[^,]*, (?=Edinburgh)/, '').trim()

const found = await findAirports({ has_scheduled_service: true })
const countries = new Intl.DisplayNames('en', { type: 'region' })
const country = (code) => { try { return countries.of(code) } catch { return code } }
const rows = found
  .filter((a) => /^[A-Z]{3}$/.test(a.iata) && ['large_airport', 'medium_airport'].includes(a.type))
  .filter((a) => Number.isFinite(Number(a.latitude)) && Number.isFinite(Number(a.longitude)))
  // Large airports first, so they win when a city has several.
  .sort((a, b) => a.type.localeCompare(b.type) || a.iata.localeCompare(b.iata))
  .map((a) => [a.iata, a.airport, city(a), country(a.country_code), Number(Number(a.latitude).toFixed(4)), Number(Number(a.longitude).toFixed(4))])
writeFileSync(new URL('../src/data/airports.json', import.meta.url), `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`)
console.log(rows.length, 'airports')
