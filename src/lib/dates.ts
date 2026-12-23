const DAY_MS = 86_400_000

/** Every date from start to end, inclusive. UTC maths, so clock changes cannot shift a day. */
export function tripDays(start: string, end: string): string[] {
  const first = Date.parse(`${start}T00:00:00Z`)
  const count = Math.round((Date.parse(`${end}T00:00:00Z`) - first) / DAY_MS) + 1
  return Array.from({ length: Math.max(count, 0) }, (_, i) =>
    new Date(first + i * DAY_MS).toISOString().slice(0, 10),
  )
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

export function formatDay(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  )
}

/** Today's date where the person is, not in UTC. */
export function today(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)
}

export function tripStatus(start: string, end: string, todayDate: string): string {
  const until = daysBetween(todayDate, start)
  if (until > 1) return `In ${until} days`
  if (until === 1) return 'Tomorrow'
  if (todayDate > end) return 'Finished'
  return `Day ${1 - until} of ${daysBetween(start, end) + 1}`
}
