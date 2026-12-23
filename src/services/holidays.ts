export type Holiday = { date: string; name: string; /** False when only part of the country has it off. */ everywhere: boolean }

/** Reads the answer defensively, and joins holidays that fall on the same day. */
export function parseHolidays(json: unknown): Holiday[] {
  if (!Array.isArray(json)) return []
  const days = new Map<string, Holiday>()
  for (const row of json as Record<string, unknown>[]) {
    const { date, name, nationalHoliday, holidayTypes } = row ?? {}
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || typeof name !== 'string') continue
    // Leaves out school, bank-only and observance days, when most people still work.
    if (Array.isArray(holidayTypes) && !holidayTypes.includes('Public')) continue
    const everywhere = nationalHoliday !== false
    const same = days.get(date)
    if (!same) days.set(date, { date, name, everywhere })
    else if (everywhere && !same.everywhere) days.set(date, { date, name, everywhere })
    else if (everywhere === same.everywhere && !same.name.split(', ').includes(name)) same.name += `, ${name}`
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date))
}

async function get(path: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(`https://date.nager.at/api/${path}`, { signal })
  if (!response.ok) throw new Error(`Holidays answered ${response.status}`)
  return response.status === 204 ? [] : response.json()
}

/** Public holidays of a country. Only the country and the year are sent. */
export async function loadHolidays(country: string, year: number, signal: AbortSignal): Promise<Holiday[]> {
  return parseHolidays(await get(`v4/Holidays/${country}/${year}`, signal))
}

export async function loadCountries(signal: AbortSignal): Promise<{ code: string; name: string }[]> {
  const json = await get('v3/AvailableCountries', signal)
  if (!Array.isArray(json)) return []
  return (json as Record<string, unknown>[])
    .flatMap(({ countryCode, name }) => (typeof countryCode === 'string' && /^[A-Z]{2}$/.test(countryCode) && typeof name === 'string' ? [{ code: countryCode, name }] : []))
    .sort((a, b) => a.name.localeCompare(b.name))
}
