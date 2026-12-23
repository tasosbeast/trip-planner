function currencyDigits(currency: string): number {
  return (
    new Intl.NumberFormat('en-IE', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  )
}

/** Formats integer minor units, e.g. 1250 EUR is €12.50 and 1250 JPY is ¥1,250. */
export function formatMoney(minor: number, currency: string): string {
  const digits = currencyDigits(currency)
  return new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: minor % 10 ** digits === 0 ? 0 : digits,
  }).format(minor / 10 ** digits)
}

/** Plain text for an input, e.g. 120050 EUR is 1200.50. */
export function moneyInput(minor: number, currency: string): string {
  const digits = currencyDigits(currency)
  return minor % 10 ** digits === 0 ? String(minor / 10 ** digits) : (minor / 10 ** digits).toFixed(digits)
}

/**
 * Reads a typed amount into minor units. Works on the text itself to avoid rounding errors.
 * Returns null when it is not clearly an amount: 1.200 could mean 1.2 or 1200.
 */
export function parseMoney(text: string, currency: string): number | null {
  const digits = currencyDigits(currency)
  const match = /^(\d+)(?:[.,](\d+))?$/.exec(text.trim())
  if (!match) return null
  const [, whole = '', fraction = ''] = match
  if (fraction.length > digits) return null
  const minor = Number(whole + fraction.padEnd(digits, '0'))
  return Number.isSafeInteger(minor) ? minor : null
}
