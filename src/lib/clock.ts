/** A time as people write it: 16:00, 16.00, 1600, 930, 9 or 4 pm. null when it is not a time. */
export function parseClock(text: string): string | null {
  const [, h, m, half] = /^(\d{1,2}?)(?:[:.]?(\d{2}))?\s*(am|pm|πμ|μμ)?$/i.exec(text.trim()) ?? []
  if (!h) return null
  const isLate = /^(pm|μμ)$/i.test(half ?? '')
  if (half && (Number(h) < 1 || Number(h) > 12)) return null
  const hour = half ? (Number(h) % 12) + (isLate ? 12 : 0) : Number(h)
  if (hour > 23 || Number(m ?? 0) > 59) return null
  return `${String(hour).padStart(2, '0')}:${m ?? '00'}`
}

/** Nothing more is expected after this, so it can be used while someone is still in the field. */
export const isWholeClock = (text: string) => /^\s*(\d{1,2}[:.]\d{2}|\d{4})\s*$/.test(text)
