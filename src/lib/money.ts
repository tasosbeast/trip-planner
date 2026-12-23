/** Formats integer minor units, e.g. 1250 EUR is €12.50 and 1250 JPY is ¥1,250. */
export function formatMoney(minor: number, currency: string): string {
  const digits =
    new Intl.NumberFormat('en-IE', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  return new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: minor % 10 ** digits === 0 ? 0 : digits,
  }).format(minor / 10 ** digits)
}
